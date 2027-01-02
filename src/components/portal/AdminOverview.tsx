import {useCallback,useEffect,useRef,useState} from 'react';
import {CheckCircle2,Clock3,AlertCircle,MinusCircle,HelpCircle,RefreshCw,Search} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {supabase} from '@/integrations/supabase/client';
import type {Tables} from '@/integrations/supabase/types';
import {buildOverview,latestPayrollPeriod,overviewColumns,type OverviewInputs,type Cell,type CellTone} from '@/portal/admin-overview';
import {todayMadrid} from '@/portal/vacation-plan';
import {liveVacationApi} from '@/portal/vacations-api';

type Worker=Tables<'workers'>;type Sig=Tables<'signatures'>;type WFile=Tables<'worker_files'>;
type Snapshot=Pick<OverviewInputs,'requests'|'templates'|'manual'|'payrolls'|'vacation'>;
const visuals:Record<CellTone,{icon:typeof CheckCircle2; classes:string}>={
 done:{icon:CheckCircle2,classes:'text-emerald-800 bg-emerald-50 border-emerald-200'},
 worker:{icon:AlertCircle,classes:'text-red-800 bg-red-50 border-red-200'},
 admin:{icon:Clock3,classes:'text-amber-900 bg-amber-50 border-amber-200'},
 unknown:{icon:HelpCircle,classes:'text-slate-700 bg-slate-100 border-slate-300'},
 na:{icon:MinusCircle,classes:'text-slate-600 bg-slate-50 border-slate-200'},
};
function StatusCell({value}:{value:Cell}){
 const {icon:Icon,classes}=visuals[value.tone];return <span title={value.detail||value.label} className={'inline-flex max-w-full items-center gap-1.5 whitespace-normal rounded-lg border px-2.5 py-2 text-sm font-medium leading-tight '+classes}><Icon aria-hidden="true" className="h-4 w-4 shrink-0"/><span>{value.label}</span></span>;
}
const empty:Snapshot={requests:null,templates:null,manual:null,payrolls:null,vacation:null};
async function read<T>(query:PromiseLike<{data:T|null;error:unknown}>):Promise<T|null>{try{const r=await query;return r.error?null:r.data;}catch{return null;}}
export function AdminOverview({workers,sigs,files,onRefresh}:{workers:Worker[];sigs:Sig[];files:WFile[];onRefresh:()=>Promise<void>}) {
 const year=Number(todayMadrid().slice(0,4));const [state,setState]=useState<Snapshot>(empty),[loading,setLoading]=useState(true),[search,setSearch]=useState(''),[filter,setFilter]=useState<'all'|'worker'|'admin'|'unknown'>('all'),[updated,setUpdated]=useState('');
 const seq=useRef(0);
 const load=useCallback(async()=>{const n=++seq.current;setLoading(true);try{
  const [requests,templates,manual,payrolls,vacation]=await Promise.all([
    read(supabase.from('document_requests').select('id,worker_id,doc_type,status,exercise_year,assigned_at,template_id,signed_at,signed_document_path,signed_document_hash')),
    read(supabase.from('document_templates').select('id,doc_type,is_active')),
    read(supabase.from('portal_documents').select('doc_key,version,file_path').eq('doc_key','manual')),
    read(supabase.from('worker_payrolls').select('worker_id,period,storage_path')),
    liveVacationApi.admin(year).catch(()=>null),
  ]);
  if(n===seq.current){setState({requests,templates,manual,payrolls,vacation});setUpdated(new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'}));}
 }finally{if(n===seq.current)setLoading(false)}},[year]);
 useEffect(()=>{void load();return()=>{seq.current++}},[load]);
 const inputs={workers,sigs,files,year,...state},rows=buildOverview(inputs),period=latestPayrollPeriod(inputs);
 const visible=rows.filter(r=>r.worker.full_name.toLocaleLowerCase('es').includes(search.toLocaleLowerCase('es'))&&(filter==='all'||filter==='worker'&&r.workerActions>0||filter==='admin'&&r.adminActions>0||filter==='unknown'&&r.unknown>0));
 const workerPending=rows.filter(r=>r.workerActions>0).length,adminPending=rows.filter(r=>r.adminActions>0).length,unknown=rows.filter(r=>r.unknown>0).length;
 return <section className="space-y-5" aria-label="Panel de estado de trabajadores">
  <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-material">Administración · Control diario</p><h3 className="heading-section mt-1">Estado general de la plantilla</h3><p className="mt-1 text-sm text-muted-foreground">Comprueba qué falta y a quién debes pedírselo. Solo personal actual; no se muestran datos de acceso.</p></div><Button variant="outline" type="button" disabled={loading} onClick={async()=>{await onRefresh();await load();}}><RefreshCw className={'mr-2 h-4 w-4 '+(loading?'animate-spin':'')}/> Actualizar</Button></header>
  {loading?<p role="status" className="rounded-xl border p-5">Comprobando documentos y vacaciones…</p>:<>
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
   <button type="button" onClick={()=>setFilter('all')} aria-pressed={filter==='all'} className="rounded-xl border bg-card p-4 text-left"><span className="text-xs text-muted-foreground">Plantilla actual</span><strong className="mt-1 block text-3xl">{rows.length}</strong><span className="text-xs">Ver todos</span></button>
   <button type="button" onClick={()=>setFilter('worker')} aria-pressed={filter==='worker'} className="rounded-xl border border-red-200 bg-red-50 p-4 text-left text-red-900"><span className="text-xs">Pedir al trabajador</span><strong className="mt-1 block text-3xl">{workerPending}</strong><span className="text-xs">Con tareas pendientes</span></button>
   <button type="button" onClick={()=>setFilter('admin')} aria-pressed={filter==='admin'} className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-left text-amber-900"><span className="text-xs">Revisar Administración</span><strong className="mt-1 block text-3xl">{adminPending}</strong><span className="text-xs">Por gestionar</span></button>
   <button type="button" onClick={()=>setFilter('unknown')} aria-pressed={filter==='unknown'} className="rounded-xl border border-slate-300 bg-slate-50 p-4 text-left text-slate-800"><span className="text-xs">Sin comprobar</span><strong className="mt-1 block text-3xl">{unknown}</strong><span className="text-xs">Información no disponible</span></button>
  </div>
  {!state.vacation?.active&&<p role="status" className="rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm text-slate-800">El calendario de {year} aún no está activo o no está disponible. Se muestra «Sin comprobar», no se dan solicitudes por ausentes.</p>}
  {(state.requests===null||state.templates===null||state.manual===null||state.payrolls===null)&&<p role="alert" className="rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm">Hay información que no se ha podido comprobar. Usa Actualizar antes de pedir documentos basándote en esas celdas.</p>}
  <div className="flex flex-wrap items-center justify-between gap-3"><div className="relative min-w-[220px] flex-1 max-w-md"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><Input className="pl-9" aria-label="Buscar trabajador por nombre" placeholder="Buscar por nombre" value={search} onChange={e=>setSearch(e.target.value)}/></div><span className="text-sm text-muted-foreground">{visible.length} de {rows.length} · Actualizado {updated}{period&&' · Última nómina '+period.slice(0,7)}</span></div>
  <div className="flex flex-wrap gap-2 text-sm" aria-label="Leyenda de estados">{([['done','Completo'],['worker','Falta al trabajador'],['admin','Pendiente de Administración'],['unknown','Sin comprobar'],['na','Consulta/no requerido']] as const).map(([tone,label])=><StatusCell key={tone} value={{tone,label}}/>)}</div>
  <div className="max-w-full overflow-x-auto rounded-xl border bg-card" tabIndex={0} role="region" aria-label="Tabla de estado por trabajador">
   <table className="w-full min-w-[1320px] border-collapse text-sm">
    <caption className="sr-only">Estado de documentos, firmas y vacaciones del año {year}</caption>
    <thead className="bg-secondary"><tr><th scope="col" className="sticky left-0 z-10 min-w-[205px] border-r bg-secondary px-4 py-4 text-left">Trabajador</th>{overviewColumns.map(c=><th key={c.key} scope="col" className="min-w-[115px] border-r px-2 py-4 text-center font-semibold leading-tight">{c.label}</th>)}<th scope="col" className="min-w-[135px] px-3 py-4 text-left">Pendientes</th></tr></thead>
    <tbody>{visible.map(r=><tr key={r.worker.id} className="border-t border-border">
     <th scope="row" className="sticky left-0 z-10 border-r bg-card px-4 py-3 text-left align-middle"><span className="block font-semibold leading-tight">{r.worker.full_name}</span>{r.worker.establishment&&<span className="mt-1 block text-xs font-normal text-muted-foreground">{r.worker.establishment}</span>}{!r.worker.active&&<span className="mt-1 block text-xs font-normal text-amber-900">Acceso pendiente</span>}<span className="mt-2 flex flex-wrap gap-1 text-[11px] font-normal xl:hidden"><span className="rounded bg-red-50 px-1.5 py-0.5 text-red-800">{r.workerActions} trabajador</span><span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-900">{r.adminActions} admin</span></span></th>
     {overviewColumns.map(c=><td key={c.key} className="border-r px-2 py-3 text-center align-middle"><StatusCell value={r.cells[c.key]}/></td>)}
     <td className="px-3 py-3 align-middle"><span className="block font-medium text-red-800">{r.workerActions} trabajador</span><span className="block text-amber-900">{r.adminActions} administración</span>{r.unknown>0&&<span className="block text-xs text-muted-foreground">{r.unknown} por verificar</span>}</td>
    </tr>)}</tbody>
   </table>{visible.length===0&&<p className="p-6 text-center text-muted-foreground">No hay trabajadores con este filtro.</p>}
  </div>
  <p className="text-xs text-muted-foreground">El check verde indica evidencia registrada: contrato archivado, firma actual comprobada, carnet validado, vacaciones aprobadas/asignadas o nómina publicada. Una solicitud de vacaciones elegida pero pendiente de aprobación aparece en ámbar. El manual es de consulta; no se presenta como firmado.</p>
  </>}
 </section>;
}
