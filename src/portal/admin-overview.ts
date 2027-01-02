import type {Tables} from '@/integrations/supabase/types';
import {countDays,isDate,overlaps,type VacationAdminCalendar,type Range} from './vacation-plan';

export type OverviewWorker=Pick<Tables<'workers'>,'id'|'full_name'|'establishment'|'active'|'is_master'|'birth_code'|'contract_path'|'requires_food_certificate'>;
type Req=Pick<Tables<'document_requests'>,'id'|'worker_id'|'doc_type'|'status'|'exercise_year'|'assigned_at'|'template_id'|'signed_at'|'signed_document_path'|'signed_document_hash'>;
type Template=Pick<Tables<'document_templates'>,'id'|'doc_type'|'is_active'>;
type Sig=Pick<Tables<'signatures'>,'worker_id'|'request_id'|'doc_key'|'doc_version'|'signed_at'|'signature_path'|'signed_pdf_path'|'signed_pdf_hash'>;
type File=Pick<Tables<'worker_files'>,'worker_id'|'kind'|'path'|'validation_status'|'replaced_by'>;
type Manual=Pick<Tables<'portal_documents'>,'doc_key'|'version'|'file_path'>;
type Pay=Pick<Tables<'worker_payrolls'>,'worker_id'|'period'|'storage_path'>;
export type CellTone='done'|'worker'|'admin'|'unknown'|'na';
export type Cell={tone:CellTone;label:string;detail?:string};
export type OverviewInputs={workers:OverviewWorker[];requests:Req[]|null;templates:Template[]|null;sigs:Sig[];files:File[];manual:Manual[]|null;payrolls:Pay[]|null;vacation:VacationAdminCalendar|null;year:number};
export const overviewColumns=[
 {key:'contract',label:'Contrato'},
 {key:'manual',label:'Manual'},
 {key:'cameras',label:'Videovigilancia'},
 {key:'rotation',label:'Rotación tiendas'},
 {key:'medical',label:'Reconocimiento médico'},
 {key:'carnet',label:'Carnet manipulador'},
 {key:'chosen',label:'Vacaciones · 15 días'},
 {key:'company',label:'Vacaciones · 16 empresa'},
 {key:'payroll',label:'Última nómina'},
] as const;
export type ColumnKey=typeof overviewColumns[number]['key'];
export type OverviewRow={worker:OverviewWorker;cells:Record<ColumnKey,Cell>;workerActions:number;adminActions:number;unknown:number};
const cell=(tone:CellTone,label:string,detail?:string):Cell=>({tone,label,detail});
const unavailable=()=>cell('unknown','Sin comprobar');
const validRange=(r:Range,y:number,n:number)=>isDate(r.start)&&isDate(r.end)&&r.start.startsWith(String(y)+'-')&&r.end.startsWith(String(y)+'-')&&countDays(r)===n;
function docCell(w:OverviewWorker,type:string,i:OverviewInputs):Cell{
 if(type==='carnet'&&!w.requires_food_certificate)return cell('na','No requerido');
 if(!i.requests||!i.templates)return unavailable();
 const rs=i.requests.filter(r=>r.worker_id===w.id&&r.doc_type===type&&r.status!=='superseded').sort((a,b)=>(b.exercise_year??0)-(a.exercise_year??0)||b.assigned_at.localeCompare(a.assigned_at));
 const current=rs[0];
 if(!current)return cell('unknown','Sin solicitud','Administración debe comprobar la asignación.');
 if(type!=='carnet'){
  const active=i.templates.filter(t=>t.is_active&&t.doc_type===type);
  if(active.length!==1||current.template_id!==active[0].id)return cell('unknown','Revisar versión');
 }
 if(type==='carnet'&&current.status==='validated'){
  const cert=i.files.filter(f=>f.worker_id===w.id&&f.kind==='carnet'&&f.validation_status==='validated'&&!f.replaced_by&&!!f.path);
  return cert.length>0?cell('done','Validado'):cell('unknown','Revisar certificado');
 }
 if((type==='medical'&&current.status==='responded')||(['cameras','rotation'].includes(type)&&current.status==='signed')){
  const evidence=current.signed_at&&current.signed_document_path&&current.signed_document_hash&&i.sigs.some(s=>s.worker_id===w.id&&s.request_id===current.id&&s.signed_pdf_path===current.signed_document_path&&s.signed_pdf_hash===current.signed_document_hash);
  return evidence?cell('done',type==='medical'?'Respuesta firmada':'Firmado',current.exercise_year?String(current.exercise_year):undefined):cell('unknown','Revisar firma');
 }
 if(current.status==='pending_review')return cell('admin','Revisar');
 if(current.status==='rejected')return cell('worker','Rechazado');
 if(current.status==='pending_signature')return cell('worker','Falta firma');
 if(current.status==='pending_response')return cell('worker','Falta respuesta');
 if(current.status==='pending_upload')return cell('worker','Falta aportar');
 return unavailable();
}
function manualCell(w:OverviewWorker,i:OverviewInputs):Cell{
 if(i.manual===null)return unavailable();
 const manual=i.manual.find(m=>m.doc_key==='manual'&&!!m.file_path);
 if(!manual)return cell('admin','Sin manual');
 // The common manual currently has a personalized read-only PDF; no new acknowledgment workflow.
 // A historical signature is not proof of acknowledgment of this current file.
 const historic=i.sigs.some(s=>s.worker_id===w.id&&s.doc_key==='manual'&&!!s.signed_at&&!!s.signature_path);
 return cell('na','Consulta',historic?'Firma histórica registrada; no verifica la versión actual.':'Disponible para leer; no hay acuse actual registrado.');
}
function vacationCells(w:OverviewWorker,i:OverviewInputs):{chosen:Cell;company:Cell}{
 if(!i.vacation?.active||i.vacation.year!==i.year)return {chosen:unavailable(),company:unavailable()};
 const v=i.vacation.workers.find(x=>x.id===w.id);
 if(!v)return {chosen:unavailable(),company:unavailable()};
 const r=v.request,co=v.company;
 const companyValid=co.length===1&&validRange(co[0],i.year,16);
 const chosenValid=!!r&&validRange(r,i.year,15);
 const conflicting=chosenValid&&companyValid&&['pending','approved'].includes(r!.status)&&overlaps(r!,co[0]);
 if(conflicting)return {chosen:cell('unknown','Solape · revisar'),company:cell('unknown','Solape · revisar')};
 let chosen:Cell;
 if(!r||r.status==='cancelled'||r.status==='rejected')chosen=cell('worker','Sin elegir',r?.status==='rejected'?'Solicitud rechazada':undefined);
 else if(!chosenValid)chosen=cell('unknown','Revisar fechas');
 else if(r.status==='approved')chosen=cell('done','Aprobadas',r.start+' – '+r.end);
 else if(r.status==='pending')chosen=cell('admin','Elegidas · por aprobar',r.start+' – '+r.end);
 else chosen=unavailable();
 const company:Cell=companyValid?cell('done','Asignadas',co[0].start+' – '+co[0].end):co.length?cell('unknown','Revisar fechas'):cell('admin','Sin asignar');
 return {chosen,company};
}
export function latestPayrollPeriod(i:OverviewInputs){const periods=i.payrolls?.map(p=>p.period).filter(Boolean).sort()??[];return periods[periods.length-1]??null;}
export function buildOverview(i:OverviewInputs):OverviewRow[]{
 const last=latestPayrollPeriod(i);
 return i.workers.filter(w=>!w.is_master&&(w.active||w.birth_code==='PENDING')).map(w=>{
  const cells:Record<ColumnKey,Cell>={
   contract:w.contract_path?cell('done','Archivado','Contrato disponible; no certifica una nueva firma.'):cell('admin','Falta contrato'),
   manual:manualCell(w,i),
   cameras:docCell(w,'cameras',i),rotation:docCell(w,'rotation',i),medical:docCell(w,'medical',i),carnet:docCell(w,'carnet',i),
   ...vacationCells(w,i),
   payroll:i.payrolls===null?unavailable():last===null?cell('admin','Sin nóminas'):i.payrolls.some(p=>p.worker_id===w.id&&p.period===last&&!!p.storage_path)?cell('done','Publicada',last.slice(0,7)):cell('admin','Falta nómina',last.slice(0,7)),
  };
  if(!w.active){for(const key of ['cameras','rotation','medical','carnet','chosen','company'] as const)if(cells[key].tone==='worker')cells[key]=cell('unknown','Acceso pendiente');}
  const values=Object.values(cells);
  return {worker:w,cells,workerActions:values.filter(c=>c.tone==='worker').length,adminActions:values.filter(c=>c.tone==='admin').length,unknown:values.filter(c=>c.tone==='unknown').length};
 });
}
