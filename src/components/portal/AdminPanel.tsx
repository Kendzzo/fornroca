import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Eye, FileUp, UserPlus, Loader2, FileText, FolderUp, ScanSearch, X } from 'lucide-react';
import { birthCode, normalizeDni, PORTAL_DOCUMENTS, PortalDocument } from '@/portal/documents';
import { openPrivateFile, safeFileName, validateFile } from '@/portal/files';
import { InfoHint } from './InfoHint';
import { VacationsAdmin } from './VacationsAdmin';
import { PayrollAdmin } from './PayrollAdmin';
import { DocumentAdmin } from './DocumentAdmin';
import { AdminOverview } from './AdminOverview';
import { ScheduleAdmin } from './ScheduleAdmin';
import { OrdersInvitation } from './OrdersInvitation';
import { ContractAdmin, ContractUploadButton } from './ContractAdmin';
import { readContractPdf } from '@/portal/contract-pdf';
import { activationBirthCode, hasPendingBirth, pendingWorker, PENDING_BIRTH_CODE } from '@/portal/pending-worker';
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
  const [busy, setBusy] = useState(false); const [reading, setReading] = useState(false);
  const contractInput = useRef<HTMLInputElement>(null);
  const readContract = async (file: File) => {
    const invalid = validateFile(file, true);
    if (invalid) return toast.error(invalid);
    setReading(true);
    try {
      const fields = await readContractPdf(file);
      if (fields.fullName) setName(fields.fullName);
      if (fields.dni) setDni(fields.dni);
      if (fields.day) setD(fields.day);
      if (fields.month) setM(fields.month);
      if (fields.year) setY(fields.year);
      if (fields.fullName || fields.dni || fields.day) toast.success('Datos copiados del contrato. Revísalos antes de dar de alta.');
      else toast.error(fields.hasText ? 'No he encontrado los datos. Escríbelos manualmente en los recuadros.' : 'Este PDF no contiene texto legible. Escribe los datos manualmente; el contrato se podrá subir igualmente.');
    } catch {
      toast.error('No se pudo leer este PDF. Escribe los datos manualmente.');
    } finally { setReading(false); }
  };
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

  const prepare = async () => {
    const record = pendingWorker(name,dni);
    if (!record) return toast.error('Introduce nombre y DNI/NIE válido.');
    if (d || m || y) return toast.error('Borra los campos de nacimiento si aún no conoces la fecha, o completa el alta normal.');
    setBusy(true);
    try {
      const {error}=await supabase.from('workers').insert(record);
      if(error) return toast.error(error.code==='23505'?'Ese DNI ya existe.':'No se pudo preparar la ficha.');
      toast.success('Ficha preparada, sin acceso hasta completar el nacimiento.');
      setName('');setDni('');onAdded();
    } finally {setBusy(false);}
  };
  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-5 md:p-6">
      <div className="flex items-center gap-2">
        <h3 className="heading-section text-foreground">1. Añadir un trabajador</h3>
        <InfoHint text="Estos serán sus datos de entrada: primero el DNI y después esta fecha de nacimiento. Si ya está dado de alta, pasa directamente al apartado de contratos." />
      </div>
      <div className="flex flex-col gap-3 rounded-md border border-border bg-secondary p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="font-medium">¿Tienes su contrato en PDF?</p>
          <p className="text-sm text-muted-foreground">Puedo intentar copiar su nombre, DNI y fecha. Nada se guarda hasta que pulses «Dar de alta».</p>
        </div>
        <Button type="button" variant="outline" disabled={reading} onClick={() => contractInput.current?.click()}>
          {reading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanSearch className="mr-2 h-4 w-4" />}
          {reading ? 'Leyendo PDF…' : 'Leer datos del contrato'}
        </Button>
        <input ref={contractInput} type="file" accept="application/pdf,.pdf" className="sr-only" tabIndex={-1} aria-label="Seleccionar contrato para leer los datos"
          onChange={(event) => { const file = event.target.files?.[0]; if (file) void readContract(file); event.target.value = ''; }} />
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
      <div className="rounded-md border border-border bg-secondary p-3 space-y-2"><p className="text-sm">¿Falta la fecha de nacimiento? Prepara una ficha sin acceso. Puedes añadir sus nóminas y documentos y activarla cuando tengas la fecha real.</p><Button type="button" variant="outline" disabled={busy} onClick={()=>void prepare()}>Preparar ficha sin fecha de nacimiento</Button></div>
    </section>
  );
}

function WorkerDetail({ worker, sigs, files, onChange, onClose }: { worker: Worker; sigs: Sig[]; files: WFile[]; onChange: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState<'document' | null>(null);
  const [birthDay,setBirthDay]=useState(''),[birthMonth,setBirthMonth]=useState(''),[birthYear,setBirthYear]=useState(''),[activating,setActivating]=useState(false);
  const awaitingBirth=hasPendingBirth(worker.birth_code);
  const completeBirth=async()=>{
    const code=activationBirthCode(birthDay,birthMonth,birthYear);
    if(!code) return toast.error('Introduce una fecha de nacimiento real y válida.');
    if(!awaitingBirth||worker.active||worker.is_master||worker.user_id) return toast.error('La ficha cambió; vuelve a cargarla.');
    if(!window.confirm('¿Activar esta ficha con la fecha de nacimiento comprobada? Sus documentos estarán disponibles para su titular.'))return;
    setActivating(true);
    try{
      const {data,error}=await supabase.from('workers').update({birth_code:code,active:true}).eq('id',worker.id).eq('birth_code',PENDING_BIRTH_CODE).eq('active',false).eq('is_master',false).is('user_id',null).select('id').maybeSingle();
      if(error||!data)return toast.error('No se pudo activar la ficha. Revisa si ha cambiado.');
      toast.success('Ficha activada correctamente');onChange();
    }finally{setActivating(false);}
  };
  const carnets = files.filter((file) => file.kind === 'carnet');
  const otherFiles = files.filter((file) => file.kind === 'document');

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
    if(awaitingBirth)return toast.error('Completa antes la fecha de nacimiento.');
    if (!window.confirm(worker.active ? '¿Dar de baja el acceso de esta persona? Sus archivos y firmas se conservarán.' : '¿Reactivar su acceso al portal?')) return;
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
          <ContractUploadButton worker={worker} onUploaded={onChange} />
          {worker.contract_path && <Button type="button" variant="outline" onClick={() => openPrivateFile(worker.contract_path ?? '')}><Eye className="mr-2 h-4 w-4" /> Ver contrato</Button>}
          {!worker.is_master && !awaitingBirth && <Button type="button" variant={worker.active ? 'destructive' : 'default'} onClick={toggle}>{worker.active ? 'Dar de baja' : 'Reactivar'}</Button>}
          {!worker.is_master && !awaitingBirth && <InfoHint text={worker.active ? 'Al dar de baja, la persona no podrá entrar en el portal. Sus documentos y firmas se conservan.' : 'Al reactivar, la persona podrá volver a entrar con su DNI y fecha de nacimiento.'} />}
        </div>
      </section>

      {awaitingBirth && <section className="space-y-3 rounded-md border border-border bg-card p-4">
        <h4 className="font-semibold">Pendiente de fecha de nacimiento</h4>
        <p className="text-sm text-muted-foreground">Los documentos pueden prepararse, pero el trabajador no puede entrar hasta que completes y confirmes su fecha real.</p>
        <div className="grid grid-cols-3 gap-2">
          <Input aria-label="Día de nacimiento pendiente" inputMode="numeric" maxLength={2} placeholder="DD" value={birthDay} onChange={e=>setBirthDay(e.target.value.replace(/\D/g,''))}/>
          <Input aria-label="Mes de nacimiento pendiente" inputMode="numeric" maxLength={2} placeholder="MM" value={birthMonth} onChange={e=>setBirthMonth(e.target.value.replace(/\D/g,''))}/>
          <Input aria-label="Año de nacimiento pendiente" inputMode="numeric" maxLength={4} placeholder="AAAA" value={birthYear} onChange={e=>setBirthYear(e.target.value.replace(/\D/g,''))}/>
        </div><Button type="button" disabled={activating} onClick={()=>void completeBirth()}>Completar fecha y activar acceso</Button>
      </section>}
      <section>
        <div className="mb-2 flex items-center gap-2"><h4 className="font-medium">Firmas anteriores registradas</h4><InfoHint text="Este es un histórico. Para el estado actual por versión y ejercicio, consulta Gestión documental." /></div>
        <ul className="space-y-2">
          {PORTAL_DOCUMENTS.map((doc) => {
            const s = sigs.find((x) => x.doc_key === doc.key);
            return (
              <li key={doc.key} className="flex flex-wrap items-center gap-3 rounded-md bg-card p-3 text-sm">
                <span className="flex-1 font-medium">{doc.title}</span>
                {s ? <>
                  <span className="text-muted-foreground">{new Date(s.signed_at).toLocaleString('es-ES')}{s.choice && ` · ${doc.choices?.find((c) => c.value === s.choice)?.label}`}</span>
                  <Button type="button" size="sm" variant="ghost" onClick={() => openPrivateFile(s.signature_path)}><Eye className="mr-1 h-4 w-4" /> Firma</Button>
                </> : <span className="text-muted-foreground">Sin firma visible en el histórico</span>}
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
  const [tab, setTab] = useState<'overview'|'people'|'contracts'|'documents'|'payroll'|'vacations'|'schedules'|'common'|'purchases'>('overview');
  const [loadState, setLoadState] = useState<'loading'|'ready'|'error'>('loading');

  const load = useCallback(async () => {
    const [w, s, f] = await Promise.all([
      supabase.from('workers').select('*').order('full_name'),
      supabase.from('signatures').select('*').order('signed_at', { ascending: false }),
      supabase.from('worker_files').select('*').order('created_at', { ascending: false }),
    ]);
    if (w.error || s.error || f.error) { setLoadState('error'); toast.error('No se pudo actualizar toda la información. Inténtalo otra vez.'); return; }
    setLoadState('ready');
    setWorkers(w.data ?? []); setSigs(s.data ?? []); setFiles(f.data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = workers.filter((w) => (w.full_name + w.dni).toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h2 className="heading-editorial text-foreground">Gestión de trabajadores</h2>
        <p className="text-muted-foreground">Controla altas, contratos y obligaciones documentales desde un único lugar.</p>
        {loadState==='ready' && <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-border bg-card p-4"><p className="text-sm text-muted-foreground">Activos</p><p className="text-2xl font-semibold">{workers.filter(w=>w.active&&!w.is_master).length}</p></div>
          <div className="rounded-lg border border-border bg-card p-4"><p className="text-sm text-muted-foreground">Activos con contrato</p><p className="text-2xl font-semibold">{workers.filter(w=>w.active&&!w.is_master&&w.contract_path).length}</p></div>
          <div className="rounded-lg border border-border bg-card p-4"><p className="text-sm text-muted-foreground">Activos sin contrato</p><p className="text-2xl font-semibold">{workers.filter(w=>w.active&&!w.is_master&&!w.contract_path).length}</p></div>
        </div>}
        <nav aria-label="Secciones de gestión" className="flex flex-wrap gap-2">{([['overview','Estado general'],['schedules','Horarios'],['people','Trabajadores'],['contracts','Contratos'],['documents','Gestión documental'],['payroll','Nóminas'],['vacations','Vacaciones'],['common','Manual común'],['purchases','Accesos a compras']] as const).map(([v,label])=><Button key={v} type="button" aria-pressed={tab===v} variant={tab===v?'default':'outline'} onClick={()=>{setTab(v);setOpenId(null);}}>{label}</Button>)}</nav>
      </div>
      {loadState==='loading' && <p role="status">Cargando trabajadores…</p>}
      {loadState==='error' && <div role="alert" className="space-y-3"><p>No se pudieron comprobar los datos. No se muestran datos incompletos.</p><Button onClick={()=>{setLoadState('loading');void load()}}>Reintentar</Button></div>}
      {tab==='overview' && loadState==='ready' && <AdminOverview workers={workers} sigs={sigs} files={files} onRefresh={load}/>}
      {tab==='contracts' && loadState==='ready' && <ContractAdmin workers={workers} onChange={load} />}
      {tab==='purchases' && <OrdersInvitation />}
      {tab==='documents' && <DocumentAdmin />}
      {tab==='schedules' && loadState==='ready' && <ScheduleAdmin workers={workers}/>}
      {tab==='vacations' && loadState==='ready' && <VacationsAdmin />}
      {tab==='payroll' && loadState==='ready' && <PayrollAdmin workers={workers} />}
      {tab==='common' && <SharedDocuments />}
      {tab==='people' && loadState==='ready' && <>
      <AddWorker onAdded={load} />
      <div className="space-y-2">
        <Label htmlFor="worker-search" className="text-lg">Buscar un trabajador</Label>
        <Input id="worker-search" placeholder="Escribe su nombre o DNI" value={q} onChange={(e) => setQ(e.target.value)} className="h-12" />
      </div>
      <ul className="overflow-hidden rounded-md border border-border bg-card">
        {shown.length === 0 && <li className="p-6 text-center text-muted-foreground">No hay trabajadores que coincidan con la búsqueda.</li>}
        {shown.map((w) => {
          const wsigs = sigs.filter((s) => s.worker_id === w.id);
          const isOpen = openId === w.id;
          return (
            <li key={w.id} className="border-b border-border last:border-0">
              <button type="button" onClick={() => setOpenId(isOpen ? null : w.id)} aria-expanded={isOpen} className="flex w-full flex-wrap items-center gap-3 p-4 text-left hover:bg-secondary">
                <span className="flex-1 font-medium">{w.full_name}{w.establishment && <span className="text-muted-foreground"> · {w.establishment}</span>}</span>
                {w.is_master && <Badge>Master</Badge>}
                {hasPendingBirth(w.birth_code) ? <Badge variant="outline">Pendiente de fecha</Badge> : !w.active && <Badge variant="destructive">Baja</Badge>}
                <Badge variant="outline" className={!w.contract_path ? 'border-gold' : ''}>{w.contract_path ? 'Contrato disponible' : 'Sin contrato'}</Badge>
              </button>
              {isOpen && <WorkerDetail worker={w} sigs={wsigs} files={files.filter((f) => f.worker_id === w.id)} onChange={load} onClose={() => setOpenId(null)} />}
            </li>
          );
        })}
      </ul>
      </>}
    </section>
  );
}
