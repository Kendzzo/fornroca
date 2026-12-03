import {useEffect,useState} from 'react';
import { Button } from '@/components/ui/button';
import { Upload, Camera, Loader2, Download } from 'lucide-react';
import { toast } from 'sonner';
import { documentAction, documentDownload, multipart, STATUS_LABELS, formatDocumentDate } from '@/portal/management';
import type {DocumentRequest} from '@/portal/management';
import type {Tables} from '@/integrations/supabase/types';
import {InfoHint} from './InfoHint';
import {PdfReader} from './PdfReader';
export function CertificateUpload({request,files,maxMb,onUploaded}:{request:DocumentRequest;files:Tables<'worker_files'>[];maxMb:number;onUploaded:()=>void}) {
 const [file,setFile]=useState<File|null>(null),[url,setUrl]=useState<string|null>(null),[busy,setBusy]=useState(false),[uploadId,setUploadId]=useState('');
 useEffect(()=>{if(!file){setUrl(null);return;}const value=URL.createObjectURL(file);setUrl(value);return()=>URL.revokeObjectURL(value)},[file]);
 const select=(f?:File)=>{
  if(!f)return;
  if(!['application/pdf','image/png','image/jpeg'].includes(f.type)){toast.error('Selecciona un PDF, JPG o PNG. Convierte HEIC a JPG antes de subirlo.');return;}
  if(f.size>maxMb*1024*1024){toast.error(`El máximo es ${maxMb} MB.`);return;}
  setFile(f);setUploadId(crypto.randomUUID());
 };
 const upload=async()=>{
  if(!file)return;setBusy(true);
  try{await documentAction(multipart('upload_certificate',file,{request_id:request.id,upload_id:uploadId}));toast.success('Certificado recibido. Pendiente de revisión.');setFile(null);onUploaded();}
  catch(e){toast.error(e instanceof Error?e.message:'No se pudo subir el certificado.');}finally{setBusy(false);}
 };
 const view=async(id:string)=>{try{const link=await documentDownload({file_id:id});window.open(link,'_blank','noopener,noreferrer');}catch(e){toast.error(e instanceof Error?e.message:'No se pudo abrir.')}};
 return <div className="space-y-6">
  <div className="space-y-3 border-l-4 border-gold bg-secondary p-5">
   <h3 className="text-lg font-semibold">DOCUMENTACIÓN OBLIGATORIA</h3>
   <p>Para el desempeño de funciones relacionadas con la manipulación de alimentos en FornRoca, es obligatorio acreditar la formación adecuada en higiene y seguridad alimentaria.</p>
   <p>Debes aportar tu certificado de formación en manipulación de alimentos mediante este apartado.</p>
   <p>Sube un documento completo, legible y correspondiente a tu identidad. La documentación será revisada por la empresa.</p>
  </div>
  <div className="flex flex-wrap items-center gap-3">
   <Button asChild variant="outline" className="h-auto min-h-14 whitespace-normal"><label><Upload/> Seleccionar archivo<input aria-label="Seleccionar certificado" className="sr-only" type="file" accept="application/pdf,image/jpeg,image/png" disabled={busy} onChange={e=>{select(e.target.files?.[0]);e.target.value=''}}/></label></Button>
   <Button asChild variant="outline" className="h-auto min-h-14 whitespace-normal"><label><Camera/> Fotografiar certificado<input aria-label="Fotografiar certificado" className="sr-only" type="file" accept="image/jpeg,image/png" capture="environment" disabled={busy} onChange={e=>{select(e.target.files?.[0]);e.target.value=''}}/></label></Button>
   <InfoHint text={`PDF, JPG o PNG de hasta ${maxMb} MB. Comprueba que se lee entero antes de confirmar.`}/>
  </div>
  <p className="text-sm text-muted-foreground">PDF, JPG o PNG · máximo {maxMb} MB</p>
  {file&&url&&<div className="space-y-4">
   <h3 className="text-lg font-medium">Revisa tu certificado: {file.name}</h3>
   {file.type==='application/pdf'?<PdfReader url={url}/>:<img src={url} alt="Vista previa del certificado seleccionado" className="max-h-96 w-full object-contain"/>}
   <div className="flex flex-wrap gap-3"><Button disabled={busy} onClick={upload} className="h-14">{busy?<Loader2 className="animate-spin"/>:<Upload/>} Confirmar subida</Button><Button variant="outline" disabled={busy} onClick={()=>setFile(null)}>Cancelar</Button></div>
  </div>}
  {files.length>0&&<section className="space-y-3 border-t border-border pt-5"><h3 className="heading-section">Histórico de certificados</h3>{files.map(f=><div key={f.id} className="space-y-2 border-b border-border py-3">
   <p className="break-words font-medium">{f.file_name}</p><p className="text-sm text-muted-foreground">{STATUS_LABELS[f.validation_status??'pending_review']} · {formatDocumentDate(f.created_at)}</p>
   {f.rejection_reason&&<p className="text-destructive">Motivo: {f.rejection_reason}</p>}
   <Button variant="outline" onClick={()=>view(f.id)}><Download/> Ver y descargar</Button>
  </div>)}</section>}
 </div>;
}
