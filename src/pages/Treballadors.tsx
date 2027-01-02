import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Palmtree, FileText, FolderOpen, ShieldCheck, LogOut, ArrowLeft, AlertTriangle, CheckCircle2, Loader2, ChevronRight, RefreshCw, Clock3, ReceiptText } from 'lucide-react';
import logo from '@/assets/logo-fornroca.png';
import { birthCode, normalizeDni } from '@/portal/documents';
import { documentAction } from '@/portal/management';
import { summarizeWorkspace, type WorkspaceSummary } from '@/portal/workspace-summary';
import { DocumentsView } from '@/components/portal/DocumentsView';
import { VacationsView } from '@/components/portal/VacationsView';
import { PayrollView } from '@/components/portal/PayrollView';
import { ContractView } from '@/components/portal/ContractView';
import { AdminPanel } from '@/components/portal/AdminPanel';
import { InfoHint } from '@/components/portal/InfoHint';
import type { Tables } from '@/integrations/supabase/types';

export const VACATIONS_URL = 'https://calendariofornroca.lovable.app';

type Worker = Tables<'workers'>;
type View = 'menu' | 'contract' | 'documents' | 'payroll' | 'vacations' | 'admin';

const viewNames: Record<Exclude<View, 'menu'>, string> = {
  contract: 'Tu contrato',
  documents: 'Tus documentos',
  payroll: 'Mis nóminas',
  vacations: 'Mis vacaciones',
  admin: 'Gestión de trabajadores',
};

function LoginForm({ onDone }: { onDone: () => void }) {
  const [dni, setDni] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!dni || !day || !month || !year) return setError('Rellena el DNI y los tres recuadros de la fecha.');
    if (!/^[A-Z0-9]{5,12}$/.test(normalizeDni(dni))) return setError('Revisa el DNI.');
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('portal-login', {
        body: { dni: normalizeDni(dni), birth: birthCode(day, month, year) },
      });
      if (error || !data?.ok) throw new Error(data?.error ?? 'No se pudo entrar. Revisa los datos e inténtalo otra vez.');
      const session = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
      if (session.error || !session.data.session) throw new Error('No se pudo iniciar la sesión. Inténtalo otra vez.');
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo entrar. Inténtalo otra vez.');
    } finally { setBusy(false); }
  };

  const box = 'h-16 text-center text-2xl tracking-widest';
  return (
    <div className="mx-auto w-full max-w-md space-y-5">
      <Button asChild variant="ghost" className="-ml-3">
        <a href="/"><ArrowLeft className="mr-2 h-5 w-5" /> Volver a la web</a>
      </Button>
      <form onSubmit={submit} className="space-y-8 rounded-md border border-border bg-card p-6 shadow-sm md:p-8">
        <div className="space-y-2 text-center">
          <p className="text-caption text-material">Área de trabajadores</p>
          <h1 className="heading-section text-foreground">Entra en tu espacio</h1>
          <p className="text-muted-foreground">Solo necesitas estos dos datos. No hace falta correo ni contraseña.</p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Label htmlFor="dni" className="text-lg">1. Tu DNI</Label>
            <InfoHint text="Escribe los números y la letra de tu DNI, sin espacios ni guiones." />
          </div>
          <Input id="dni" value={dni} onChange={(e) => setDni(e.target.value)} placeholder="12345678A"
            autoComplete="off" className="h-16 text-2xl uppercase tracking-widest" />
          <p className="text-sm text-muted-foreground">Números y letra, sin espacios.</p>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-lg font-medium">2. Tu fecha de nacimiento</legend>
          <div className="flex items-center gap-2">
            <p className="text-sm text-muted-foreground">Día, mes y año</p>
            <InfoHint text="Escribe el día, el mes y el año en que naciste. Por ejemplo: 05 / 03 / 1985." />
          </div>
          <div className="grid grid-cols-[1fr_1fr_1.4fr] gap-3">
            <div><Input aria-label="Día" inputMode="numeric" maxLength={2} placeholder="DD" value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, ''))} className={box} /><p className="mt-1 text-center text-sm text-muted-foreground">Día</p></div>
            <div><Input aria-label="Mes" inputMode="numeric" maxLength={2} placeholder="MM" value={month} onChange={(e) => setMonth(e.target.value.replace(/\D/g, ''))} className={box} /><p className="mt-1 text-center text-sm text-muted-foreground">Mes</p></div>
            <div><Input aria-label="Año" inputMode="numeric" maxLength={4} placeholder="AAAA" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))} className={box} /><p className="mt-1 text-center text-sm text-muted-foreground">Año</p></div>
          </div>
        </fieldset>

        {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-center text-destructive">{error}</p>}

        <Button type="submit" disabled={busy} className="h-16 w-full text-xl">
          {busy ? <><Loader2 className="mr-2 h-6 w-6 animate-spin" /> Entrando…</> : '3. Entrar'}
        </Button>
      </form>
    </div>
  );
}

function WorkspaceLink({ icon: Icon, label, description, onClick, href, status }: {
  icon: typeof Palmtree; label: string; description: string; onClick?: () => void; href?: string; status?: string;
}) {
  const cls = 'group flex min-h-32 w-full items-center gap-4 rounded-lg border border-border bg-card p-5 text-left shadow-sm transition hover:border-gold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring sm:p-6';
  const inner = <><span className="shrink-0 rounded-lg bg-accent p-4"><Icon className="h-7 w-7 text-foreground" aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="block text-lg font-semibold">{label}</span><span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{description}</span>{status && <span className="mt-2 inline-block rounded-md bg-secondary px-2 py-1 text-xs font-medium">{status}</span>}</span><ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" /></>;
  return href ? <a href={href} target="_blank" rel="noopener noreferrer" className={cls} aria-label={label + ' (abre otra aplicación)'}>{inner}</a> : <button type="button" className={cls} onClick={onClick}>{inner}</button>;
}

export default function Treballadors() {
  const [loading, setLoading] = useState(true);
  const [worker, setWorker] = useState<Worker | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [summary, setSummary] = useState<WorkspaceSummary | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [view, setView] = useState<View>('menu');
  const sequence = useRef(0);

  const load = useCallback(async () => {
    const run = ++sequence.current;
    setProblem(null);
    setSummary(null);
    try {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (run !== sequence.current) return;
      if (error && error.name !== 'AuthSessionMissingError') throw error;
      if (!user) { setWorker(null); setIsAdmin(false); setView('menu'); return; }
      const [w, roles] = await Promise.all([
        supabase.from('workers').select('*').eq('user_id', user.id).maybeSingle(),
        supabase.from('user_roles').select('role').eq('user_id', user.id),
      ]);
      if (run !== sequence.current) return;
      if (w.error || roles.error) throw new Error('No se pudo comprobar el acceso.');
      if (!w.data?.active) {
        setWorker(null); setIsAdmin(false); setView('menu');
        setProblem('No hay una ficha activa asociada a esta sesión. Contacta con la empresa.');
        return;
      }
      setWorker(w.data);
      setIsAdmin(!!roles.data?.some(r => r.role === 'admin'));
      // Document synchronization can fail independently of the worker session.
      try {
        await documentAction({ action: 'sync' });
        const { data, error } = await supabase.from('document_requests').select('*').eq('worker_id', w.data.id);
        if (!error && run === sequence.current) setSummary(summarizeWorkspace(data ?? [], w.data.requires_food_certificate));
      } catch { /* Leave status unknown, never show all complete after a failed sync. */ }
    } catch {
      if (run !== sequence.current) return;
      setWorker(null); setIsAdmin(false); setView('menu');
      setProblem('No se ha podido verificar tu sesión. Comprueba la conexión e inténtalo de nuevo.');
    } finally { if (run === sequence.current) setLoading(false); }
  }, []);

  useEffect(() => {
    document.title = 'Área de trabajadores · Forn Roca';
    void load();
    return () => { sequence.current++; };
  }, [load]);

  const logout = async () => {
    ++sequence.current;
    setWorker(null); setIsAdmin(false); setSummary(null); setView('menu'); setLoading(false); setProblem(null);
    const result = await supabase.auth.signOut({ scope: 'local' });
    if (result.error) setProblem('No se ha podido confirmar el cierre de sesión. Cierra la pestaña y vuelve a intentarlo.');
  };
  const retry = () => { setLoading(true); void load(); };
  const goToMenu = () => { setView('menu'); void load(); };
  const docStatus = summary ? summary.ready ? 'Al día' : summary.action > 0 ? summary.action + (summary.action === 1 ? ' acción pendiente' : ' acciones pendientes') : summary.review > 0 ? 'En revisión' : 'Pendiente de comprobación' : 'Estado por comprobar';

  return (
    <div className="min-h-screen bg-secondary">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="container-editorial flex h-20 items-center justify-between gap-4">
          <a href="/" aria-label="Ir a la web de Forn Roca"><img src={logo} alt="Forn Roca" className="h-10 w-auto" /></a>
          <div className="flex items-center gap-3"><span className="hidden text-sm font-medium sm:block">Portal de trabajadores</span>{(worker || problem) && <Button variant="outline" onClick={logout}><LogOut className="mr-2 h-4 w-4" /> Salir</Button>}</div>
        </div>
      </header>

      {worker && view !== 'menu' && <nav aria-label="Navegación del portal" className="sticky top-20 z-20 border-b border-border bg-background/95 backdrop-blur"><div className="container-editorial flex min-h-16 items-center gap-3 py-2"><Button variant="ghost" onClick={goToMenu} className="-ml-3 shrink-0 text-base"><ArrowLeft className="mr-2 h-5 w-5" /> Mi espacio</Button><span className="truncate text-sm text-muted-foreground">/ {viewNames[view]}</span></div></nav>}
      <main className={view==='admin'&&isAdmin?'mx-auto w-full max-w-[1700px] px-4 py-8 sm:px-6 lg:px-8 md:py-12':'container-editorial py-8 md:py-12'}>
        {loading ? <div role="status" className="flex items-center justify-center gap-3 py-24"><Loader2 className="h-8 w-8 animate-spin" /> Cargando tu espacio…</div>
        : problem ? <section className="mx-auto max-w-md space-y-4 rounded-lg border border-border bg-card p-6"><AlertTriangle className="h-7 w-7 text-material"/><h1 className="text-xl font-semibold">Acceso no disponible</h1><p role="alert">{problem}</p><Button onClick={retry}><RefreshCw className="mr-2 h-4 w-4"/> Reintentar</Button><Button variant="outline" onClick={logout}>Cerrar sesión</Button></section>
        : !worker ? <LoginForm onDone={retry} />
        : view === 'menu' ? <div className="mx-auto max-w-5xl space-y-6">
          <section className="rounded-xl border border-border bg-card px-6 py-7 shadow-sm sm:px-8">
            <p className="text-sm font-semibold uppercase tracking-wide text-material">Mi espacio personal</p>
            <h1 className="heading-editorial mt-2 text-foreground">{worker.full_name}</h1>
            {worker.establishment && <p className="mt-2 text-muted-foreground">Centro de trabajo: {worker.establishment}</p>}
            <p className="mt-2 text-muted-foreground">Consulta tus documentos, contratos y vacaciones desde aquí.</p>
          </section>
          <section aria-label="Estado de documentación" className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-semibold uppercase tracking-wide text-material">Documentación laboral</p><h2 className="mt-2 text-2xl font-semibold">{summary ? summary.ready ? 'Todo al día' : summary.action > 0 ? 'Tienes tareas pendientes' : 'Estado de tus documentos' : 'Estado no comprobado'}</h2></div>{summary?.ready ? <CheckCircle2 className="h-8 w-8 text-emerald-700" aria-hidden="true"/> : <Clock3 className="h-8 w-8 text-material" aria-hidden="true"/>}</div>
            {summary ? <><div className="mt-4 flex justify-between gap-2 text-sm"><span>{summary.completed} de {summary.expected} completados</span><span>{Math.round(summary.completed / summary.expected * 100)}%</span></div><progress aria-label="Documentación laboral completada" className="mt-2 h-3 w-full accent-primary" value={summary.completed} max={summary.expected}/><div className="mt-4 flex flex-wrap gap-3 text-sm text-muted-foreground">{summary.action > 0 && <span>{summary.action} por hacer</span>}{summary.review > 0 && <span>{summary.review} en revisión</span>}{summary.unavailable > 0 && <span>{summary.unavailable} por comprobar</span>}</div></> : <p className="mt-3 text-sm text-muted-foreground">No se han podido comprobar las obligaciones. Puedes volver a consultar el estado sin perder tus documentos.</p>}
            <div className="mt-5 flex flex-wrap gap-2"><Button onClick={()=>setView('documents')}>Ver mis documentos <ChevronRight className="ml-1 h-4 w-4"/></Button>{!summary && <Button variant="outline" onClick={()=>void load()}>Actualizar estado</Button>}</div>
          </section>
          <div className="grid gap-4 sm:grid-cols-2">
            <WorkspaceLink icon={FileText} label="Mi contrato" description="Consulta y lee el PDF que ha subido la empresa." status={worker.contract_path ? 'Contrato disponible' : 'Aún no disponible'} onClick={()=>setView('contract')}/>
            <WorkspaceLink icon={FolderOpen} label="Mis documentos" description="Firma, descarga copias y aporta certificados." status={docStatus} onClick={()=>setView('documents')}/>
            <WorkspaceLink icon={ReceiptText} label="Mis nóminas" description="Consulta y descarga tus recibos mensuales de salario." status="Acceso protegido" onClick={()=>setView('payroll')}/>
            <WorkspaceLink icon={Palmtree} label="Mis vacaciones" description="Consulta el calendario de vacaciones." status="Elige tus días y consulta las aprobaciones" onClick={()=>setView('vacations')}/>
            {isAdmin && <WorkspaceLink icon={ShieldCheck} label="Administración" description="Gestiona trabajadores, contratos y documentación." onClick={()=>setView('admin')}/>}
          </div>
          <p className="text-center text-sm text-muted-foreground">Si utilizas un dispositivo compartido, cierra sesión al terminar.</p>
        </div>
        : <div className={view==='admin'&&isAdmin?'mx-auto min-w-0 w-full space-y-8':'mx-auto max-w-5xl space-y-8'}>
          {view === 'vacations' && <VacationsView />}
          {view === 'payroll' && <PayrollView key={worker.id} worker={worker} />}
          {view === 'contract' && <ContractView worker={worker} />}
          {view === 'documents' && <DocumentsView worker={worker} onChange={()=>void load()} />}
          {view === 'admin' && isAdmin && <AdminPanel />}
        </div>}
      </main>
    </div>
  );
}
