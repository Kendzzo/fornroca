import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Eye, FileUp, UserPlus, Loader2, FileText, FolderUp, X } from 'lucide-react';
import { birthCode, normalizeDni, PORTAL_DOCUMENTS, PortalDocument } from '@/portal/documents';
import { openPrivateFile, safeFileName, validateFile } from '@/portal/files';
import { InfoHint } from './InfoHint';
import { DocumentAdmin } from './DocumentAdmin';
import { OrdersInvitation } from './OrdersInvitation';
import type { Tables } from '@/integrations/supabase/types';

type Worker = Tables<'workers'>;
type Sig = Tables<'signatures'>;
type WFile = Tables<'worker_files'>;
type SharedDoc = Tables<'portal_documents'>;

function SharedDocuments() {
  const [documents, setDocuments] = useState<SharedDoc[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('portal_documents').select('*');
    if (error) toast.error('No se pudieron cargar los documentos comunes.');
    setDocuments(data ?? []);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const upload = async (doc: PortalDocument, file: File) => {
    const invalid = validateFile(file, true);
    if (invalid) return toast.error(invalid);
    setBusyKey(doc.key);
    const previous = documents.find((item) => item.doc_key === doc.key);
    const path = `${doc.key}/${Date.now()}-${safeFileName(file.name)}`;
    const { error: uploadError } = await supabase.storage.from('portal-documents').upload(path, file, { contentType: 'application/pdf' });
    if (uploadError) {
      setBusyKey(null);
      return toast.error('No se pudo subir el PDF. Revisa el archivo e inténtalo otra vez.');
    }
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from('portal_documents').upsert({
      doc_key: doc.key,
      file_name: file.name,
      file_path: path,
      version: (previous?.version ?? 0) + 1,
      updated_at: new Date().toISOString(),
      updated_by: user?.id ?? null,
    });
    setBusyKey(null);
    if (error) return toast.error('El PDF se subió, pero no se pudo actualizar la lista. Inténtalo otra vez.');
    toast.success(previous ? 'PDF sustituido correctamente' : 'PDF añadido correctamente');
    load();
  };

  return (
    <section className="space-y-5 rounded-md border border-border bg-card p-5 md:p-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <h3 className="heading-section text-foreground">Documentos para todos</h3>
          <InfoHint text="Sube cada PDF una sola vez. Todos los trabajadores verán el mismo documento antes de firmarlo." />
        </div>
        <p className="text-muted-foreground">El manual común de consulta se gestiona aquí. Las plantillas de firma tienen su propia gestión documental.</p>
      </div>
      {loading ? <Loader2 className="h-7 w-7 animate-spin text-material" /> : (
        <ul className="space-y-3">
          {PORTAL_DOCUMENTS.filter((doc) => doc.key === 'manual').map((doc) => {
            const current = documents.find((item) => item.doc_key === doc.key);
            const busy = busyKey === doc.key;
            return (
              <li key={doc.key} className="flex flex-col gap-3 rounded-md border border-border bg-secondary p-4 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground">{doc.title}</p>
                  {current ? (
                    <p className="truncate text-sm text-muted-foreground">{current.file_name} · versión {current.version}</p>
                  ) : <p className="text-sm text-muted-foreground">Todavía no has subido el PDF.</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {current && <Button type="button" size="sm" variant="outline" onClick={() => openPrivateFile(current.file_path, 'portal-documents')}><Eye className="mr-2 h-4 w-4" /> Ver PDF</Button>}
                  <label className={`inline-flex h-9 items-center rounded-md border border-input bg-background px-3 text-sm font-medium ${busy ? 'cursor-wait opacity-70' : 'cursor-pointer'}`}>
                    {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileUp className="mr-2 h-4 w-4" />}
                    {current ? 'Sustituir PDF' : 'Subir PDF'}
                    <input type="file" accept="application/pdf,.pdf" className="sr-only" disabled={busyKey !== null}
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(doc, f); e.target.value = ''; }} />
                  </label>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function AddWorker({ onAdded }: { onAdded: () => void }) {
  const [name, setName] = useState(''); const [dni, setDni] = useState('');
  const [d, setD] = useState(''); const [m, setM] = useState(''); const [y, setY] = useState('');
  const [busy, setBusy] = useState(false);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !dni || !d || !m || !y) return toast.error('Rellena todos los campos.');
    setBusy(true);
    const { error } = await supabase.from('workers').insert({ full_name: name.trim(), dni: normalizeDni(dni), birth_code: birthCode(d, m, y) });
    setBusy(false);
    if (error) return toast.error(error.code === '23505' ? 'Ese DNI ya existe.' : 'No se pudo dar de alta.');
    toast.success('Trabajador dado de alta');
    setName(''); setDni(''); setD(''); setM(''); setY('');
    onAdded();
  };
  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-5 md:p-6">
      <div className="flex items-center gap-2">
        <h3 className="heading-section text-foreground">Añadir un trabajador</h3>
        <InfoHint text="Estos serán sus datos de entrada: primero el DNI y después esta fecha de nacimiento." />
      </div>
      <form onSubmit={add} className="grid gap-4 md:grid-cols-[2fr_1.3fr_2fr_auto] md:items-end">
        <div className="space-y-1"><Label htmlFor="n">Nombre completo</Label><Input id="n" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="dn">DNI</Label><Input id="dn" value={dni} onChange={(e) => setDni(e.target.value)} className="uppercase" /></div>
        <div className="space-y-1"><Label>Nacimiento (DD / MM / AAAA)</Label>
          <div className="grid grid-cols-[1fr_1fr_1.5fr] gap-2">
            <Input aria-label="Día" inputMode="numeric" maxLength={2} value={d} onChange={(e) => setD(e.target.value.replace(/\D/g, ''))} />
            <Input aria-label="Mes" inputMode="numeric" maxLength={2} value={m} onChange={(e) => setM(e.target.value.replace(/\D/g, ''))} />
            <Input aria-label="Año" inputMode="numeric" maxLength={4} value={y} onChange={(e) => setY(e.target.value.replace(/\D/g, ''))} />
          </div></div>
        <Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><UserPlus className="mr-2 h-4 w-4" /> Dar de alta</>}</Button>
      </form>
    </section>
  );
}

function WorkerDetail({ worker, sigs, files, onChange, onClose }: { worker: Worker; sigs: Sig[]; files: WFile[]; onChange: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState<'contract' | 'document' | null>(null);
  const carnets = files.filter((file) => file.kind === 'carnet');
  const otherFiles = files.filter((file) => file.kind === 'document');

  const uploadContract = async (file: File) => {
    const invalid = validateFile(file, true);
    if (invalid) return toast.error(invalid);
    setBusy('contract');
    const path = `${worker.id}/contract/${Date.now()}-${safeFileName(file.name)}`;
    const { error: uploadError } = await supabase.storage.from('worker-files').upload(path, file, { contentType: 'application/pdf' });
    if (uploadError) { setBusy(null); return toast.error('No se pudo subir el contrato.'); }
    const { error } = await supabase.from('workers').update({ contract_path: path }).eq('id', worker.id);
    setBusy(null);
    if (error) return toast.error('No se pudo vincular el contrato a este trabajador.');
    toast.success('Contrato subido correctamente'); onChange();
  };

  const uploadDocument = async (file: File) => {
    const invalid = validateFile(file);
    if (invalid) return toast.error(invalid);
    setBusy('document');
    const path = `${worker.id}/documents/${Date.now()}-${safeFileName(file.name)}`;
    const { error: uploadError } = await supabase.storage.from('worker-files').upload(path, file, { contentType: file.type || 'application/octet-stream' });
    if (uploadError) { setBusy(null); return toast.error('No se pudo subir el archivo.'); }
    const { error } = await supabase.from('worker_files').insert({ worker_id: worker.id, kind: 'document', path, file_name: file.name });
    setBusy(null);
    if (error) return toast.error('No se pudo añadir el archivo a la ficha.');
    toast.success('Archivo añadido correctamente'); onChange();
  };

  const toggle = async () => {
    const { error } = await supabase.from('workers').update({ active: !worker.active }).eq('id', worker.id);
    if (error) return toast.error('No se pudo cambiar el estado.');
    toast.success(worker.active ? 'Trabajador dado de baja' : 'Trabajador reactivado'); onChange();
  };

  return (
    <div className="space-y-6 border-t border-border bg-secondary p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xl font-medium">Ficha de {worker.full_name}</h3>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}><X className="mr-1 h-4 w-4" /> Cerrar ficha</Button>
      </div>

      <section className="space-y-3">
        <div className="flex items-center gap-2"><h4 className="font-medium">Contrato</h4><InfoHint text="Este PDF es privado y solo lo verán este trabajador y el administrador." /></div>
        <div className="flex flex-wrap items-center gap-3">
          <label className={`inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm ${busy ? 'cursor-wait opacity-70' : 'cursor-pointer'}`}>
            {busy === 'contract' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileUp className="mr-2 h-4 w-4" />}
            {worker.contract_path ? 'Sustituir contrato (PDF)' : 'Subir contrato (PDF)'}
            <input type="file" accept="application/pdf,.pdf" className="sr-only" disabled={busy !== null} onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadContract(f); e.target.value = ''; }} />
          </label>
          {worker.contract_path && <Button type="button" variant="outline" onClick={() => openPrivateFile(worker.contract_path ?? '')}><Eye className="mr-2 h-4 w-4" /> Ver contrato</Button>}
          {!worker.is_master && <Button type="button" variant={worker.active ? 'destructive' : 'default'} onClick={toggle}>{worker.active ? 'Dar de baja' : 'Reactivar'}</Button>}
          {!worker.is_master && <InfoHint text={worker.active ? 'Al dar de baja, la persona no podrá entrar en el portal. Sus documentos y firmas se conservan.' : 'Al reactivar, la persona podrá volver a entrar con su DNI y fecha de nacimiento.'} />}
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-center gap-2"><h4 className="font-medium">Firmas</h4><InfoHint text="Aquí puedes comprobar qué documentos ha firmado y ver el dibujo de cada firma." /></div>
        <ul className="space-y-2">
          {PORTAL_DOCUMENTS.map((doc) => {
            const s = sigs.find((x) => x.doc_key === doc.key);
            return (
              <li key={doc.key} className="flex flex-wrap items-center gap-3 rounded-md bg-card p-3 text-sm">
                <span className="flex-1 font-medium">{doc.title}</span>
                {s ? <>
                  <span className="text-muted-foreground">{new Date(s.signed_at).toLocaleString('es-ES')}{s.choice && ` · ${doc.choices?.find((c) => c.value === s.choice)?.label}`}</span>
                  <Button type="button" size="sm" variant="ghost" onClick={() => openPrivateFile(s.signature_path)}><Eye className="mr-1 h-4 w-4" /> Firma</Button>
                </> : <Badge variant="outline" className="border-gold">Pendiente</Badge>}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-2">
        <div className="flex items-center gap-2"><h4 className="font-medium">Carnet de manipulador</h4><InfoHint text="Son las fotos o PDF que el trabajador ha subido desde su propio portal." /></div>
        {carnets.length === 0 ? <p className="text-sm text-muted-foreground">No ha subido ninguno.</p> : carnets.map((f) => <Button type="button" key={f.id} size="sm" variant="ghost" onClick={() => openPrivateFile(f.path)}><Eye className="mr-1 h-4 w-4" /> {f.file_name}</Button>)}
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2"><h4 className="font-medium">Otros archivos personales</h4><InfoHint text="Añade cualquier otro documento de esta persona. Aparecerá en su portal, dentro de «Tus documentos»." /></div>
        <label className={`inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm ${busy ? 'cursor-wait opacity-70' : 'cursor-pointer'}`}>
          {busy === 'document' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FolderUp className="mr-2 h-4 w-4" />} Añadir archivo
          <input type="file" accept="application/pdf,image/*,.pdf" className="sr-only" disabled={busy !== null} onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadDocument(f); e.target.value = ''; }} />
        </label>
        {otherFiles.length > 0 && <div className="flex flex-wrap gap-2">{otherFiles.map((f) => <Button type="button" key={f.id} size="sm" variant="outline" onClick={() => openPrivateFile(f.path)}><FileText className="mr-2 h-4 w-4" /> {f.file_name}</Button>)}</div>}
      </section>

      <Button type="button" variant="outline" onClick={onClose}><X className="mr-2 h-4 w-4" /> Cerrar ficha</Button>
    </div>
  );
}

export function AdminPanel() {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [sigs, setSigs] = useState<Sig[]>([]);
  const [files, setFiles] = useState<WFile[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    const [w, s, f] = await Promise.all([
      supabase.from('workers').select('*').order('full_name'),
      supabase.from('signatures').select('*').order('signed_at', { ascending: false }),
      supabase.from('worker_files').select('*').order('created_at', { ascending: false }),
    ]);
    if (w.error || s.error || f.error) toast.error('No se pudo actualizar toda la información. Inténtalo otra vez.');
    setWorkers(w.data ?? []); setSigs(s.data ?? []); setFiles(f.data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = workers.filter((w) => (w.full_name + w.dni).toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h2 className="heading-editorial text-foreground">Gestión de trabajadores</h2>
        <p className="text-lg text-muted-foreground">Primero los documentos comunes; después, las fichas individuales.</p>
      </div>
      <OrdersInvitation />
      <DocumentAdmin />
      <SharedDocuments />
      <AddWorker onAdded={load} />
      <div className="space-y-2">
        <Label htmlFor="worker-search" className="text-lg">Buscar un trabajador</Label>
        <Input id="worker-search" placeholder="Escribe su nombre o DNI" value={q} onChange={(e) => setQ(e.target.value)} className="h-12" />
      </div>
      <ul className="overflow-hidden rounded-md border border-border bg-card">
        {shown.length === 0 && <li className="p-6 text-center text-muted-foreground">No hay trabajadores que coincidan con la búsqueda.</li>}
        {shown.map((w) => {
          const wsigs = sigs.filter((s) => s.worker_id === w.id);
          const signed = new Set(wsigs.map((s) => s.doc_key)).size;
          const isOpen = openId === w.id;
          return (
            <li key={w.id} className="border-b border-border last:border-0">
              <button type="button" onClick={() => setOpenId(isOpen ? null : w.id)} aria-expanded={isOpen} className="flex w-full flex-wrap items-center gap-3 p-4 text-left hover:bg-secondary">
                <span className="flex-1 font-medium">{w.full_name} <span className="text-muted-foreground">· {w.dni}</span></span>
                {w.is_master && <Badge>Master</Badge>}
                {!w.active && <Badge variant="destructive">Baja</Badge>}
                <Badge variant="outline" className={signed < PORTAL_DOCUMENTS.length ? 'border-gold' : ''}>{signed}/{PORTAL_DOCUMENTS.length} firmados</Badge>
              </button>
              {isOpen && <WorkerDetail worker={w} sigs={wsigs} files={files.filter((f) => f.worker_id === w.id)} onChange={load} onClose={() => setOpenId(null)} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
