import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
export type DocumentRequest = Tables<'document_requests'>;
export const DOCUMENT_TITLES: Record<string,string> = {
 cameras:'Comunicación de videovigilancia', rotation:'Movilidad y rotación entre establecimientos',
 medical:'Reconocimiento médico laboral', carnet:'Certificado de manipulación de alimentos',
};
export const STATUS_LABELS: Record<string,string> = {
 pending_signature:'Pendiente de firma',signed:'Firmado',pending_response:'Pendiente de responder',responded:'Respondido y firmado',
 pending_upload:'Pendiente de aportar',pending_review:'Pendiente de revisión',validated:'Validado',rejected:'Rechazado',superseded:'Sustituido',
};
export function isDocumentComplete(request: Pick<DocumentRequest,'status'|'doc_type'|'choice'>) {
 return request.status === 'signed' || request.status === 'responded' || request.status === 'validated';
}
export function currentRequests(requests: DocumentRequest[], requiresCertificate = true): DocumentRequest[] {
 return ['cameras','rotation','medical',...(requiresCertificate?['carnet']:[])].flatMap(type=> {
  const records=requests.filter(r=>r.doc_type===type).sort((a,b)=>(b.exercise_year??0)-(a.exercise_year??0)||b.assigned_at.localeCompare(a.assigned_at));
  return records[0]?[records[0]]:[];
 });
}
export function formatDocumentDate(value: string | null) {
 if(!value) return '—';
 return new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(value));
}
export async function documentAction<T = Record<string, unknown>>(body: Record<string,unknown> | FormData): Promise<T> {
 const {data,error}=await supabase.functions.invoke('portal-documents',{body});
 if(error) {
  let message='No se pudo completar la operación. Vuelve a intentarlo.';
  if(error.context instanceof Response) {
   const response=await error.context.json().catch(()=>null);
   if(response?.error) message=response.error;
  }
  throw new Error(message);
 }
 if(data?.error) throw new Error(data.error);
 return data as T;
}
export async function documentDownload(ids: {signature_id?:string;file_id?:string;template_id?:string}) {
 const data=await documentAction<{url:string}>({action:'download',...ids});
 return data.url;
}
export function multipart(action:string,file:File,fields:Record<string,string>={}) {
 const form=new FormData();form.set('action',action);form.set('file',file);
 Object.entries(fields).forEach(([key,value])=>form.set(key,value));return form;
}
