import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '@/integrations/supabase/client';
import {Button} from '@/components/ui/button';
import {Download,FileText,Loader2,X} from 'lucide-react';
import type {Tables} from '@/integrations/supabase/types';
import {monthLabel} from '@/portal/payroll-plan';
import {hashPdf} from '@/portal/payroll-split';
import {PdfReader} from './PdfReader';

export function PayrollView({worker}:{worker:{id:string}}){
 const [rows,setRows]=useState<Tables<'worker_payrolls'>[]>([]);
 const [state,setState]=useState<'loading'|'ready'|'error'|'unavailable'>('loading');
 const [busy,setBusy]=useState(false),[selected,setSelected]=useState<{url:string;name:string}|null>(null),[error,setError]=useState('');
 const ref=useRef<string|null>(null),generation=useRef(0);
 const close=()=>{generation.current++;if(ref.current)URL.revokeObjectURL(ref.current);ref.current=null;setSelected(null);setBusy(false);};
 const load=useCallback(async()=>{setState('loading');try{setRows([]);const gate=await supabase.rpc('can_access_payrolls');if(gate.error||gate.data!==true){setState('unavailable');return;}const {data,error}=await supabase.from('worker_payrolls').select('*').eq('worker_id',worker.id).order('period',{ascending:false}).order('published_at',{ascending:false});if(error)throw error;setRows(data??[]);setState('ready');}catch{setState('error');}},[worker.id]);
 useEffect(()=>{void load();return()=>{generation.current++;if(ref.current)URL.revokeObjectURL(ref.current);ref.current=null;};},[load]);
 async function open(row:Tables<'worker_payrolls'>){close();setBusy(true);setError('');const run=++generation.current;try{
 const {data,error}=await supabase.storage.from('worker-payrolls').download(row.storage_path);if(error||!data)throw new Error('No se pudo abrir la nómina.');
 if(await hashPdf(new Uint8Array(await data.arrayBuffer()))!==row.file_sha256)throw new Error('No se pudo verificar la integridad del PDF. Contacta con Administración.');
 if(run!==generation.current)return;
 const url=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));ref.current=url;setSelected({url,name:'Nomina-'+row.period.slice(0,7)+'.pdf'});
 }catch(e){if(run===generation.current)setError(e instanceof Error?e.message:'No se pudo abrir la nómina.');}finally{if(run===generation.current)setBusy(false);}}
 return <section className="space-y-5"><header><h2 className="heading-editorial">Mis nóminas</h2><p className="mt-2 text-muted-foreground">Tus recibos de salario, ordenados por mes. Solo puedes consultar los publicados en tu ficha.</p></header>
 {state==='loading'?<p role="status"><Loader2 className="inline h-4 w-4 animate-spin"/> Cargando nóminas…</p>:state==='unavailable'?<p role="status" className="rounded-lg border border-border bg-card p-6 text-muted-foreground">La consulta de nóminas está pendiente de habilitar el acceso de seguridad adicional. Contacta con Administración.</p>:state==='error'?<div className="rounded-lg border border-border bg-card p-5 space-y-3"><p role="alert">No se pudo comprobar el archivo de nóminas. No se muestran recuentos sin verificar.</p><Button variant="outline" onClick={()=>void load()}>Reintentar</Button></div>:rows.length===0?<p className="rounded-lg border border-border bg-card p-6 text-muted-foreground">Todavía no hay nóminas publicadas para ti.</p>:<ul className="divide-y divide-border rounded-lg border border-border bg-card">{rows.map(row=><li key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><span className="flex min-w-0 items-center gap-3"><FileText className="shrink-0 h-6 w-6 text-material"/><span><span className="block capitalize font-semibold">{monthLabel(row.period)}</span><span className="text-sm text-muted-foreground">Publicado {new Date(row.published_at).toLocaleDateString('es-ES')}</span></span></span><Button variant="outline" disabled={busy} onClick={()=>void open(row)}>Ver nómina</Button></li>)}</ul>}
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 {busy&&<p role="status">Comprobando el PDF…</p>}
 {selected&&<div className="rounded-lg border border-border bg-card p-4 space-y-4"><div className="flex flex-wrap gap-2 justify-between"><Button asChild><a href={selected.url} download={selected.name}><Download className="mr-2 h-4 w-4"/> Descargar PDF</a></Button><Button variant="outline" onClick={close}><X className="mr-2 h-4 w-4"/> Cerrar</Button></div><PdfReader url={selected.url}/></div>}
 </section>;
}
