import {useCallback,useEffect,useState} from 'react';
import {supabase} from '@/integrations/supabase/client';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {toast} from 'sonner';
import {ArrowLeft,CheckCircle2,FileText,Loader2,Download,ChevronRight,Bell} from 'lucide-react';
import type {Tables} from '@/integrations/supabase/types';
import {documentAction,documentDownload,currentRequests,isDocumentComplete,DOCUMENT_TITLES,STATUS_LABELS,formatDocumentDate,type DocumentRequest} from '@/portal/management';
import {openPrivateFile} from '@/portal/files';
import {PersonalizedManual} from './PersonalizedManual';
import {DocumentSignForm} from './DocumentSignForm';
import {CertificateUpload} from './CertificateUpload';
import {InfoHint} from './InfoHint';
import {summarizeWorkspace} from '@/portal/workspace-summary';
export function DocumentsView({worker,onChange}:{worker:Tables<'workers'>;onChange:()=>void}) {
 const [sharedDocs,setSharedDocs]=useState<Tables<'portal_documents'>[]>([]);
 const [requests,setRequests]=useState<DocumentRequest[]>([]),[sigs,setSigs]=useState<Tables<'signatures'>[]>([]),[files,setFiles]=useState<Tables<'worker_files'>[]>([]),[notifications,setNotifications]=useState<Tables<'portal_notifications'>[]>([]),[open,setOpen]=useState<string|null>(null),[change,setChange]=useState(false),[loading,setLoading]=useState(true),[failed,setFailed]=useState(false),[maxMb,setMaxMb]=useState(20);
 const load=useCallback(async()=>{
  try{
   const sync=await documentAction<{certificate_max_mb:number}>({action:'sync'});setMaxMb(sync.certificate_max_mb);
   const results=await Promise.all([
    supabase.from('document_requests').select('*').eq('worker_id',worker.id).order('assigned_at',{ascending:false}),
    supabase.from('signatures').select('*').eq('worker_id',worker.id).order('signed_at',{ascending:false}),
    supabase.from('worker_files').select('*').eq('worker_id',worker.id).order('created_at',{ascending:false}),
    supabase.from('portal_notifications').select('*').eq('worker_id',worker.id).is('read_at',null).order('created_at',{ascending:false}).limit(10),
    supabase.from('portal_documents').select('*').eq('doc_key','manual'),
   ]);
   if(results.some(r=>r.error))throw new Error('No se pudieron cargar tus documentos.');
   setRequests(results[0].data??[]);setSigs(results[1].data??[]);setFiles(results[2].data??[]);setNotifications(results[3].data??[]);setFailed(false);
   setSharedDocs(results[4].data??[]);
  }catch(e){setFailed(true);toast.error(e instanceof Error?e.message:'No se pudieron cargar los documentos.');}finally{setLoading(false);}
 },[worker.id]);
 useEffect(()=>{void load()},[load]);
 const selected=requests.find(r=>r.id===open),current=currentRequests(requests,worker.requires_food_certificate),summary=summarizeWorkspace(requests,worker.requires_food_certificate);
 const close=()=>{setOpen(null);setChange(false)};
 const download=async(id:string)=>{try{const url=await documentDownload({signature_id:id});window.open(url,'_blank','noopener,noreferrer');}catch(e){toast.error(e instanceof Error?e.message:'No se pudo descargar.')}};
 if(loading)return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin"/></div>;
 if(failed)return <div className="space-y-4"><p role="alert">No se pudieron cargar tus documentos.</p><Button onClick={()=>{setLoading(true);void load()}}>Volver a intentarlo</Button></div>;
 if(selected){
  const history=sigs.filter(s=>s.request_id===selected.id);
  const signed=isDocumentComplete(selected)&&selected.doc_type!=='carnet';
  return <section className="space-y-6">
   <Button variant="outline" onClick={close}><ArrowLeft/> Volver a la lista de documentos</Button>
   <div className="space-y-3"><p className="text-sm font-medium">Documento de {worker.full_name}</p><h2 className="heading-section">{DOCUMENT_TITLES[selected.doc_type]}{selected.exercise_year&&` · ${selected.exercise_year}`}</h2><Badge variant="outline">{STATUS_LABELS[selected.status]}</Badge><p className="text-sm text-muted-foreground">Asignado: {formatDocumentDate(selected.assigned_at)}{selected.signed_at&&` · ${selected.doc_type==='carnet'?'Aportado':'Firmado'}: ${formatDocumentDate(selected.signed_at)}`}</p></div>
   {selected.status==='superseded'?<p className="rounded-md border border-border p-4">Esta solicitud fue sustituida. Consulta la versión actual en tu lista de documentos.</p>:selected.doc_type==='carnet'?<CertificateUpload request={selected} files={files.filter(f=>f.kind==='carnet')} maxMb={maxMb} onUploaded={()=>{void load();onChange()}}/>:signed&&!change?<div className="space-y-4">
    <p className="flex gap-2 text-lg"><CheckCircle2 className="shrink-0 text-material"/> {selected.doc_type==='medical'?'Declaración respondida y firmada.':'Documento firmado.'}</p>
    {selected.choice&&<p>Opción registrada: {selected.choice==='accept'?'Sí, acepto.':'No, no deseo realizarlo.'}</p>}
    {history.length===0&&<p className="text-muted-foreground">Firma anterior conservada en el histórico.</p>}
    {selected.doc_type==='medical'&&<Button variant="outline" onClick={()=>setChange(true)}>Cambiar mi decisión con una nueva declaración</Button>}
   </div>:<DocumentSignForm key={`${selected.id}-${change}`} request={selected} worker={worker} change={change} onSigned={()=>{setChange(false);void load();onChange();}}/>}
   {history.length>0&&<section className="space-y-3 border-t border-border pt-5"><h3 className="heading-section">Mis copias firmadas</h3>{history.map(s=><div key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3"><p className="text-sm">{formatDocumentDate(s.signed_at)}{s.choice&&` · ${s.choice==='accept'?'Sí':'No'}`}</p><Button variant="outline" onClick={()=>download(s.id)}><Download/> {s.signed_pdf_path?'Ver y descargar PDF':'Ver firma anterior'}</Button></div>)}</section>}
   <Button variant="outline" onClick={close}><ArrowLeft/> Volver a la lista de documentos</Button>
  </section>;
 }
 return <section className="space-y-6">
  <div className="flex items-center gap-3"><h2 className="heading-editorial">Tus Documentos</h2><InfoHint text="Cada apartado muestra lo que falta. Una negativa al reconocimiento médico, firmada, también cuenta como respuesta completada."/></div>
  <p className="text-sm font-medium">Documentación de {worker.full_name}</p>
  <div className="space-y-3 border-y border-border py-5"><p className="text-xl font-medium">{summary.completed} de {summary.expected} obligaciones documentales completadas</p><progress aria-label="Documentación completada" value={summary.completed} max={summary.expected} className="h-3 w-full accent-primary"/>{summary.unavailable>0&&<p role="status" className="text-sm text-muted-foreground">Hay {summary.unavailable} obligaciones sin estado confirmado. Contacta con Administración si siguen sin aparecer.</p>}</div>
  {notifications.length>0&&<div className="space-y-3 border-l-4 border-gold bg-secondary p-4"><p className="flex items-center gap-2 font-medium"><Bell className="h-5 w-5"/> Avisos de tu documentación</p>{notifications.slice(0,3).map(n=><div key={n.id}><p className="font-medium">{n.title}</p><p className="text-sm text-muted-foreground">{n.body}</p></div>)}<Button variant="ghost" onClick={async()=>{const {error}=await supabase.from('portal_notifications').update({read_at:new Date().toISOString()}).in('id',notifications.map(n=>n.id));if(!error)void load();}}>Marcar avisos como leídos</Button></div>}
  <ul className="space-y-3">{current.map(r=><li key={r.id}><Button variant="outline" onClick={()=>setOpen(r.id)} className="h-auto min-h-32 w-full justify-start gap-4 whitespace-normal p-5 text-left">
   {isDocumentComplete(r)?<CheckCircle2 className="h-7 w-7 text-material"/>:<FileText className="h-7 w-7 text-material"/>}
   <span className="min-w-0 flex-1"><span className="block text-lg font-medium">{DOCUMENT_TITLES[r.doc_type]}{r.exercise_year&&` · ${r.exercise_year}`}</span><span className="mt-1 block text-sm text-muted-foreground">{STATUS_LABELS[r.status]}</span><span className="mt-2 block text-xs text-muted-foreground">Asignado: {formatDocumentDate(r.assigned_at)}</span></span><ChevronRight/>
  </Button></li>)}</ul>
  {requests.filter(r=>!current.some(c=>c.id===r.id)).length>0&&<section className="space-y-3 border-t border-border pt-5"><h3 className="heading-section">Documentación de otros ejercicios y versiones</h3>{requests.filter(r=>!current.some(c=>c.id===r.id)).map(r=><Button key={r.id} variant="outline" className="h-auto min-h-14 w-full justify-start whitespace-normal text-left" onClick={()=>setOpen(r.id)}>{DOCUMENT_TITLES[r.doc_type]} · {r.exercise_year??formatDocumentDate(r.assigned_at)} · {STATUS_LABELS[r.status]}</Button>)}</section>}
  {sigs.filter(s=>!s.request_id).length>0&&<section className="space-y-3 border-t border-border pt-5"><h3 className="heading-section">Firmas anteriores conservadas</h3>{sigs.filter(s=>!s.request_id).map(s=><Button key={s.id} variant="outline" className="h-auto min-h-14 w-full justify-start whitespace-normal" onClick={()=>download(s.id)}>{DOCUMENT_TITLES[s.doc_key]??s.doc_key} · {formatDocumentDate(s.signed_at)}</Button>)}</section>}
  {files.filter(f=>f.kind==='document').length>0&&<section className="space-y-3 border-t border-border pt-5"><h3 className="heading-section">Otros documentos de la empresa</h3>{files.filter(f=>f.kind==='document').map(f=><Button key={f.id} variant="outline" className="h-auto min-h-14 w-full justify-start whitespace-normal" onClick={()=>openPrivateFile(f.path)}><FileText/>{f.file_name}</Button>)}</section>}
  {sharedDocs.length>0&&<section className="space-y-3 border-t border-border pt-5"><h3 className="heading-section">Manual del trabajador</h3>{sharedDocs.map(d=><PersonalizedManual key={d.doc_key+'-'+d.version} worker={worker} manual={d}/>)}</section>}
 </section>;
}
