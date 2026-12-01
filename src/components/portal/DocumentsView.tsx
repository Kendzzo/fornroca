import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, FileText, Loader2, Upload, Eye } from 'lucide-react';
import { SignaturePad } from './SignaturePad';
import { InfoHint } from './InfoHint';
import { PORTAL_DOCUMENTS, PortalDocument, sha256 } from '@/portal/documents';
import { openPrivateFile, validateFile } from '@/portal/files';
import type { Tables } from '@/integrations/supabase/types';

type Sig = Tables<'signatures'>;
type WFile = Tables<'worker_files'>;
type SharedDoc = Tables<'portal_documents'>;

function SharedPdf({ document }: { document?: SharedDoc }) {
  if (!document) return null;
  return (
    <div className="space-y-3 rounded-md border-2 border-material bg-card p-5">
      <div className="flex items-start gap-3">
        <FileText className="mt-1 h-7 w-7 shrink-0 text-material" />
        <div>
          <p className="text-lg font-medium text-foreground">Documento oficial en PDF</p>
          <p className="text-muted-foreground">Ábrelo y léelo con calma. Después vuelve a esta pantalla para firmar.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="lg" onClick={() => openPrivateFile(document.file_path, 'portal-documents')}><Eye className="mr-2 h-5 w-5" /> Abrir y leer el PDF</Button>
        <InfoHint text="El PDF se abre en una pestaña nueva. Cuando termines, vuelve a esta pestaña y continúa con la firma." />
      </div>
    </div>
  );
}

function CarnetUpload({ worker, files, onUploaded }: { worker: Tables<'workers'>; files: WFile[]; onUploaded: () => void }) {
  const [busy, setBusy] = useState(false);
  const upload = async (file: File) => {
    const invalid = validateFile(file);
    if (invalid) return toast.error(invalid);
    setBusy(true);
    const ext = file.name.split('.').pop() || 'bin';
    const path = `${worker.id}/carnet/${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from('worker-files').upload(path, file, { contentType: file.type });
    if (uploadError) { setBusy(false); return toast.error('No se pudo subir el archivo.'); }
    const { error } = await supabase.from('worker_files').insert({ worker_id: worker.id, kind: 'carnet', path, file_name: file.name });
    setBusy(false);
    if (error) return toast.error('No se pudo guardar el carnet en tu ficha.');
    toast.success('Carnet subido correctamente');
    onUploaded();
  };
  return (
    <div className="space-y-3 rounded-md border border-border bg-secondary p-4">
      <div className="flex items-center gap-2">
        <p className="text-lg font-medium">Sube una foto o PDF de tu carnet</p>
        <InfoHint text="Pulsa el recuadro y elige una foto de tu galería o un PDF. Espera hasta ver el mensaje de confirmación." />
      </div>
      <label className={`flex min-h-16 items-center justify-center gap-2 rounded-md border-2 border-dashed border-material bg-card p-4 text-center text-lg ${busy ? 'cursor-wait opacity-70' : 'cursor-pointer'}`}>
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />} {busy ? 'Subiendo…' : 'Hacer foto o elegir archivo'}
        <input type="file" accept="image/*,application/pdf" className="sr-only" disabled={busy}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
      </label>
      {files.map((f) => <Button type="button" key={f.id} variant="outline" onClick={() => openPrivateFile(f.path)} className="w-full justify-start"><Eye className="mr-2 h-4 w-4" /> Ver {f.file_name}</Button>)}
    </div>
  );
}

function SignForm({ doc, worker, files, sharedDoc, onSigned, onFiles }: {
  doc: PortalDocument; worker: Tables<'workers'>; files: WFile[]; sharedDoc?: SharedDoc; onSigned: () => void; onFiles: () => void;
}) {
  const [name, setName] = useState(worker.full_name);
  const [choice, setChoice] = useState<string | null>(null);
  const [sig, setSig] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const needsFile = doc.needsUpload && files.length === 0;
  const ready = !!sig && name.trim().length > 2 && (!doc.choices || choice) && !needsFile;

  const sign = async () => {
    if (!ready || !sig) return;
    setBusy(true);
    try {
      const signedAt = new Date().toISOString();
      const statement = doc.choices?.find((c) => c.value === choice)?.statement ?? '';
      const version = sharedDoc ? String(sharedDoc.version) : doc.version;
      const blob = await (await fetch(sig)).blob();
      const path = `${worker.id}/signatures/${doc.key}-${Date.now()}.png`;
      const up = await supabase.storage.from('worker-files').upload(path, blob, { contentType: 'image/png' });
      if (up.error) throw up.error;
      const content_hash = await sha256([doc.key, version, doc.text, statement, sharedDoc?.file_path ?? '', name.trim(), worker.dni, signedAt, sig].join('|'));
      const { error } = await supabase.from('signatures').insert({
        worker_id: worker.id, doc_key: doc.key, doc_version: version, choice, signer_name: name.trim(),
        signature_path: path, content_hash, user_agent: navigator.userAgent, signed_at: signedAt,
      });
      if (error) throw error;
      toast.success('Documento firmado correctamente');
      onSigned();
    } catch (e) {
      console.error(e);
      toast.error('No se pudo guardar la firma. No cierres la página e inténtalo otra vez.');
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <p className="text-lg font-medium">1. Lee el documento</p>
        <SharedPdf document={sharedDoc} />
        <div className="max-h-64 overflow-y-auto rounded-md border border-border bg-secondary p-5 text-lg leading-relaxed">{doc.text}</div>
      </div>

      {doc.needsUpload && <div className="space-y-3"><p className="text-lg font-medium">2. Adjunta tu carnet</p><CarnetUpload worker={worker} files={files} onUploaded={onFiles} /></div>}

      {doc.choices && (
        <div className="space-y-3">
          <div className="flex items-center gap-2"><p className="text-lg font-medium">Elige una opción</p><InfoHint text="Las dos opciones son válidas. Pulsa la que prefieras; podrás cambiarla antes de firmar." /></div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {doc.choices.map((c) => (
              <button key={c.value} type="button" onClick={() => setChoice(c.value)} aria-pressed={choice === c.value}
                className={`min-h-16 rounded-md border-2 p-4 text-lg font-medium transition ${choice === c.value ? 'border-foreground bg-foreground text-background' : 'border-border bg-card'}`}>
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="signer" className="text-lg">Tu nombre completo</Label>
        <Input id="signer" value={name} onChange={(e) => setName(e.target.value)} className="h-14 text-lg" />
      </div>

      <SignaturePad onChange={setSig} />

      <p className="rounded-md bg-secondary p-4 text-base text-muted-foreground">Al pulsar «Firmar documento» acepto este documento. Se guardará mi firma con la fecha y la hora.</p>
      <div className="flex items-center gap-3">
        <Button type="button" onClick={sign} disabled={!ready || busy} className="h-16 flex-1 text-xl">
          {busy ? <><Loader2 className="mr-2 h-6 w-6 animate-spin" /> Guardando…</> : 'Firmar documento'}
        </Button>
        <InfoHint text="El botón se activa cuando has completado todo lo anterior. Si no se puede pulsar, revisa que hayas elegido opción, adjuntado el carnet y dibujado tu firma." />
      </div>
      {needsFile && <p className="text-center text-muted-foreground">Primero sube tu carnet.</p>}
    </div>
  );
}

export function DocumentsView({ worker, onChange }: { worker: Tables<'workers'>; onChange: () => void }) {
  const [sigs, setSigs] = useState<Sig[]>([]);
  const [files, setFiles] = useState<WFile[]>([]);
  const [sharedDocs, setSharedDocs] = useState<SharedDoc[]>([]);
  const [open, setOpen] = useState<PortalDocument | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [{ data: s }, { data: f }, { data: d }] = await Promise.all([
      supabase.from('signatures').select('*').eq('worker_id', worker.id).order('signed_at', { ascending: false }),
      supabase.from('worker_files').select('*').eq('worker_id', worker.id).order('created_at', { ascending: false }),
      supabase.from('portal_documents').select('*'),
    ]);
    setSigs(s ?? []); setFiles(f ?? []); setSharedDocs(d ?? []);
    setLoading(false);
  }, [worker.id]);
  useEffect(() => { load(); }, [load]);

  const sigFor = (key: string) => sigs.find((s) => s.doc_key === key);
  const pending = PORTAL_DOCUMENTS.filter((d) => !sigFor(d.key)).length;
  const carnets = files.filter((file) => file.kind === 'carnet');
  const otherFiles = files.filter((file) => file.kind === 'document');

  if (open) {
    const done = sigFor(open.key);
    const sharedDoc = sharedDocs.find((item) => item.doc_key === open.key);
    return (
      <section className="space-y-6 rounded-md border border-border bg-card p-5 md:p-8">
        <Button type="button" variant="outline" onClick={() => setOpen(null)}><ArrowLeft className="mr-2 h-4 w-4" /> Volver a la lista de documentos</Button>
        <h2 className="heading-section text-foreground">{open.title}</h2>
        {done ? (
          <div className="space-y-5">
            <p className="flex items-center gap-2 text-lg text-foreground"><CheckCircle2 className="h-6 w-6 shrink-0 text-material" /> Firmado el {new Date(done.signed_at).toLocaleString('es-ES')}{done.choice && <> · {open.choices?.find((c) => c.value === done.choice)?.label}</>}</p>
            <SharedPdf document={sharedDoc} />
            <div className="rounded-md border border-border bg-secondary p-5 text-lg leading-relaxed">{open.text}</div>
            <Button type="button" variant="outline" onClick={() => openPrivateFile(done.signature_path)}><Eye className="mr-2 h-4 w-4" /> Ver mi firma</Button>
            {open.needsUpload && <CarnetUpload worker={worker} files={carnets} onUploaded={load} />}
          </div>
        ) : (
          <SignForm doc={open} worker={worker} files={carnets} sharedDoc={sharedDoc} onFiles={load}
            onSigned={async () => { await load(); onChange(); setOpen(null); }} />
        )}
        <div className="border-t border-border pt-5"><Button type="button" variant="outline" onClick={() => setOpen(null)}><ArrowLeft className="mr-2 h-4 w-4" /> Volver a la lista de documentos</Button></div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-3"><h2 className="heading-editorial text-foreground">Tus Documentos</h2><InfoHint text="Pulsa cada documento para leerlo y firmarlo. Los que ya tienen una marca verde están terminados." /></div>
        <p className="text-lg text-muted-foreground">Pulsa un documento para abrirlo. Podrás volver a esta lista cuando quieras.</p>
      </div>
      {loading ? <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-material" /></div> : pending > 0 ? (
        <p role="status" className="flex items-center gap-3 rounded-md bg-gold/20 p-4 text-lg text-foreground"><AlertTriangle className="h-6 w-6 shrink-0" /> Tienes {pending} {pending === 1 ? 'documento' : 'documentos'} por firmar. Son obligatorios.</p>
      ) : (
        <p className="flex items-center gap-3 rounded-md bg-accent p-4 text-lg"><CheckCircle2 className="h-6 w-6 text-material" /> Todo firmado. ¡Gracias!</p>
      )}
      <ul className="space-y-3">
        {PORTAL_DOCUMENTS.map((d) => {
          const done = !!sigFor(d.key);
          const hasPdf = sharedDocs.some((item) => item.doc_key === d.key);
          return (
            <li key={d.key}>
              <button type="button" onClick={() => setOpen(d)} className="flex w-full items-center gap-4 rounded-md border-2 border-border bg-card p-5 text-left transition hover:border-gold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring">
                {done ? <CheckCircle2 className="h-8 w-8 shrink-0 text-material" /> : <AlertTriangle className="h-8 w-8 shrink-0 text-gold" />}
                <span className="flex-1">
                  <span className="block text-xl font-medium text-foreground">{d.title}</span>
                  <span className="block text-muted-foreground">{done ? 'Firmado · pulsar para consultar' : d.short}{hasPdf ? ' · PDF disponible' : ''}</span>
                </span>
                <ChevronRight className="h-6 w-6 shrink-0 text-muted-foreground" />
              </button>
            </li>
          );
        })}
      </ul>

      {otherFiles.length > 0 && (
        <section className="space-y-4 border-t border-border pt-6">
          <div className="flex items-center gap-2"><h3 className="heading-section text-foreground">Otros documentos de la empresa</h3><InfoHint text="Estos archivos son solo para consultar. No necesitas firmarlos." /></div>
          <div className="grid gap-3 sm:grid-cols-2">{otherFiles.map((file) => <Button type="button" key={file.id} variant="outline" className="h-auto min-h-14 justify-start whitespace-normal py-3 text-left" onClick={() => openPrivateFile(file.path)}><FileText className="mr-2 h-5 w-5 shrink-0" /> {file.file_name}</Button>)}</div>
        </section>
      )}
    </section>
  );
}
