import {useEffect,useRef,useState} from 'react';
import {supabase} from '@/integrations/supabase/client';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {AlertTriangle,CheckCircle2,FileUp,Loader2} from 'lucide-react';
import {type PayrollWorker,type PageMatch,makePayrollPlan} from '@/portal/payroll-plan';
import {hashPdf,inspectPayrollPdf,splitPayrollPdf,renderPayrollForWorker,MAX_PAYROLL_BYTES} from '@/portal/payroll-pdf';
import {PdfReader} from './PdfReader';

export function PayrollAdmin({workers}:{workers:PayrollWorker[]}){
 const [period,setPeriod]=useState(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit'}).format(new Date()));
 const [pages,setPages]=useState<PageMatch[]>([]),[sourceHash,setSourceHash]=useState(''),[name,setName]=useState('');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(''),[reviewed,setReviewed]=useState(false);
 const [preview,setPreview]=useState<{page:number,url:string}|null>(null),[seen,setSeen]=useState<number[]>([]);
 const bytes=useRef<Uint8Array|null>(null),url=useRef<string|null>(null),seq=useRef(0);
 const [adminReady,setAdminReady]=useState<'loading'|'ready'|'unavailable'>('loading');
 useEffect(()=>{let alive=true;supabase.rpc('can_manage_payrolls').then(({data,error})=>{if(alive)setAdminReady(!error&&data===true?'ready':'unavailable');},()=>{if(alive)setAdminReady('unavailable');});return()=>{alive=false;seq.current++;if(url.current)URL.revokeObjectURL(url.current);bytes.current=null;};},[]);
 function closePreview(){if(url.current)URL.revokeObjectURL(url.current);url.current=null;setPreview(null);}
 function reset(){seq.current++;closePreview();bytes.current=null;setPages([]);setSourceHash('');setName('');setReviewed(false);setSeen([]);}
 async function select(file:File){reset();setError('');setMessage('');setBusy(true);const run=seq.current;try{
  if(file.size>MAX_PAYROLL_BYTES)throw new Error('El máximo es 50 MB.');
  const raw=new Uint8Array(await file.arrayBuffer());const result=await inspectPayrollPdf(raw,workers);
  if(run!==seq.current)return;
  bytes.current=raw;setPages(result.pages);setSourceHash(result.sourceHash);setName(file.name);
 }catch(e){if(run===seq.current)setError(e instanceof Error?e.message:'No se pudo leer el PDF.');}finally{if(run===seq.current)setBusy(false);}}
 async function show(p:number){closePreview();const run=++seq.current;try{if(!bytes.current)return;const data=await splitPayrollPdf(bytes.current,[p]);if(run!==seq.current)return;const u=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));url.current=u;setPreview({page:p,url:u});}catch{setError('No se pudo mostrar esa página.');}}
 function assign(p:number,id:string){setPages(list=>list.map(x=>x.page===p?{...x,workerId:id||null,checked:false}:x));setReviewed(false);}
 const auto=pages.filter(p=>p.candidates.length===1).length,blocked=pages.filter(p=>p.blocked).length,checked=pages.filter(p=>p.checked).length;
 async function publish(){
 if(busy||!reviewed||adminReady!=='ready'||!bytes.current||!/^\d{4}-\d{2}$/.test(period))return;
 setError('');setMessage('');setBusy(true);
 try{
  const groups=makePayrollPlan(pages,workers,pages.length);
  const old=await supabase.from('payroll_import_batches').select('source_sha256').eq('source_sha256',sourceHash).maybeSingle();
  if(old.error)throw new Error('No se pudo comprobar si este PDF ya existe.');
  if(old.data)throw new Error('Este PDF ya fue publicado. No se duplicará.');
  const items=[];
  for(const g of groups){
   const data=await renderPayrollForWorker(bytes.current,g.pages);
   if(data.byteLength>MAX_PAYROLL_BYTES)throw new Error('Una nómina individual supera el límite de tamaño.');
   const hash=await hashPdf(data),path=g.workerId+'/'+sourceHash+'/'+hash+'.pdf';
   const upload=await supabase.storage.from('worker-payrolls').upload(path,new Blob([data],{type:'application/pdf'}),{contentType:'application/pdf',upsert:false});
   if(upload.error){
    const previous=await supabase.storage.from('worker-payrolls').download(path);
    if(previous.error||!previous.data||await hashPdf(new Uint8Array(await previous.data.arrayBuffer()))!==hash)throw new Error('No se pudo preparar todo el lote. No se han publicado nóminas; puedes reintentar.');
   }
   items.push({worker_id:g.workerId,file_sha256:hash,pages:g.pages});
  }
  const {data,error}=await supabase.rpc('publish_payroll_batch',{p_source_sha256:sourceHash,p_period:period+'-01',p_page_count:pages.length,p_items:items});
  if(error||data!==items.length)throw new Error('No se ha podido confirmar la publicación. Comprueba el histórico antes de reintentar.');
  reset();setMessage('Nóminas publicadas para '+data+' trabajadores. Cada uno verá solamente la suya.');
 }catch(e){setError(e instanceof Error?e.message:'No se pudo publicar.');}finally{setBusy(false);}
 }
 return <section className="space-y-5"><header className="space-y-2"><h3 className="heading-section">Importar nóminas</h3><p className="text-muted-foreground">Sube el PDF conjunto del gestor. El sistema localiza los DNI/NIE del personal, divide el PDF y prepara las nóminas individuales. El archivo conjunto no se sube a la base de datos. Se publica una copia visual individual de alta resolución, no el archivo conjunto ni sus recursos ocultos; los PDF firmados requieren originales individuales.</p></header>
 {adminReady==='unavailable'&&<div role="status" className="rounded-lg border border-border bg-secondary p-4"><AlertTriangle className="inline h-5 w-5 mr-2"/>La publicación de nóminas aún no está habilitada para esta sesión. Puedes preparar el reparto local, pero no se publicarán archivos.</div>}
 <div className="rounded-lg border border-border bg-card p-5 space-y-4"><div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="payroll-period">Mes de las nóminas</Label><Input id="payroll-period" type="month" value={period} disabled={busy} onChange={e=>{setPeriod(e.target.value);setReviewed(false);}}/></div><div><Label htmlFor="payroll-file">PDF conjunto del gestor</Label><Input id="payroll-file" type="file" accept=".pdf,application/pdf" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void select(f);}}/></div></div><p className="text-sm text-muted-foreground">Máximo 50 MB y 300 páginas. El análisis se realiza en el navegador; revisa todas las páginas y el periodo antes de confirmar.</p>{name&&<p className="break-all font-medium">{name}</p>}</div>
 {busy&&<p role="status"><Loader2 className="inline h-5 w-5 animate-spin"/> Procesando lote…</p>}
 {error&&<p role="alert" className="rounded-md border border-destructive/40 p-3 text-destructive">{error}</p>}
 {message&&<p role="status" className="rounded-md bg-secondary p-4"><CheckCircle2 className="inline mr-2 h-5 w-5"/>{message}</p>}
 {pages.length>0&&<><div className="flex flex-wrap gap-3"><span className="rounded-md bg-card border px-3 py-2">{pages.length} páginas</span><span className="rounded-md bg-card border px-3 py-2">{auto} coincidencias automáticas</span><span className="rounded-md bg-card border px-3 py-2">{checked} revisadas</span>{blocked>0&&<span className="text-destructive">{blocked} bloqueadas por identidad no verificable</span>}</div>
 <div className="overflow-x-auto rounded-md border border-border bg-card"><table className="w-full text-left text-sm"><thead><tr className="bg-secondary"><th className="p-3">Página</th><th className="p-3">Trabajador</th><th className="p-3">Revisión</th></tr></thead><tbody className="divide-y">{pages.map(p=><tr key={p.page}><td className="p-3"><Button size="sm" variant="outline" disabled={busy} onClick={()=>void show(p.page)}>Ver {p.page}</Button></td><td className="p-3">{p.blocked?<span className="text-destructive">Identidad no verificable: revisar o pedir PDF individual</span>:<><select aria-label={'Trabajador página '+p.page} value={p.workerId??''} disabled={busy||p.candidates.length===1} onChange={e=>assign(p.page,e.target.value)} className="max-w-[250px] rounded-md border border-border bg-background p-2"><option value="">Asignar tras revisar</option>{workers.map(w=><option key={w.id} value={w.id}>{w.full_name}{!w.active?' (baja)':''}</option>)}</select><p className="text-xs text-muted-foreground">{p.candidates.length===1?'DNI/NIE localizado; verifica la página':'Sin coincidencia única; no se asigna automáticamente'}</p></>}</td><td className="p-3"><label className="flex items-center gap-2"><input type="checkbox" checked={p.checked} disabled={busy||p.blocked||!p.workerId||!seen.includes(p.page)} onChange={e=>{setPages(list=>list.map(x=>x.page===p.page?{...x,checked:e.target.checked}:x));setReviewed(false);}}/> Revisada</label></td></tr>)}</tbody></table></div>
 {preview&&<div className="rounded-md border border-border bg-card p-4"><div className="flex justify-between gap-3"><h4 className="font-semibold">Página {preview.page} · comprueba el titular y el mes</h4><Button size="sm" variant="outline" onClick={closePreview}>Cerrar</Button></div><PdfReader url={preview.url} onRead={()=>setSeen(prev=>prev.includes(preview.page)?prev:[...prev,preview.page])}/></div>}
 <div className="rounded-md border border-border bg-card p-5 space-y-3"><label className="flex items-start gap-3"><input type="checkbox" className="mt-1" checked={reviewed} disabled={busy||checked!==pages.length||blocked>0||!period} onChange={e=>setReviewed(e.target.checked)}/><span>He comprobado que todas las páginas pertenecen únicamente al trabajador indicado y al periodo seleccionado.</span></label><div className="flex flex-wrap gap-3"><Button onClick={()=>void publish()} disabled={busy||!reviewed||adminReady!=='ready'}><FileUp className="mr-2 h-4 w-4"/> Publicar nóminas revisadas</Button><Button variant="outline" disabled={busy} onClick={()=>{reset();setError('');}}>Cancelar lote</Button></div><p className="text-xs text-muted-foreground">La publicación es conjunta: los PDF separados permanecen privados hasta que se confirme todo el lote. No puede incluir páginas sin revisar.</p></div></>}
 </section>;
}
