import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Loader2, FileText, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { documentAction, type DocumentRequest } from '@/portal/management';
import type { Tables } from '@/integrations/supabase/types';
import { SignaturePad } from './SignaturePad';
import { PdfReader } from './PdfReader';
import { InfoHint } from './InfoHint';
interface Preview { operation_id:string; url:string; declaration:string; template_version:number; }
export function DocumentSignForm({ request, worker, change = false, onSigned }:{request:DocumentRequest;worker:Tables<'workers'>;change?:boolean;onSigned:()=>void}) {
 const [choice,setChoice]=useState<string>(''),[preview,setPreview]=useState<Preview|null>(null),[read,setRead]=useState(false),[confirmed,setConfirmed]=useState(false),[signature,setSignature]=useState<string|null>(null),[busy,setBusy]=useState(false);
 const medical=request.doc_type==='medical';
 const open=async()=>{
  setBusy(true);setRead(false);setConfirmed(false);setSignature(null);
  try{setPreview(await documentAction<Preview>({action:'preview',request_id:request.id,...(medical?{choice,change}:{})}));}
  catch(e){toast.error(e instanceof Error?e.message:'No se pudo abrir el documento.');}finally{setBusy(false);}
 };
 const sign=async()=>{
  if(!preview||!signature||!confirmed||!read||busy)return;
  setBusy(true);
  try{await documentAction({action:'sign',operation_id:preview.operation_id,signature,confirmed:true});toast.success('Documento firmado. Tu copia ya está disponible.');onSigned();}
  catch(e){toast.error(e instanceof Error?e.message:'No se pudo guardar. Conserva esta pantalla y vuelve a intentarlo.');}finally{setBusy(false);}
 };
 if(!worker.full_name.trim()||!worker.dni.trim())return <p role="alert" className="text-destructive">Falta tu nombre completo o DNI/NIE. Contacta con la empresa antes de firmar.</p>;
 return <div className="space-y-6">
  <dl className="grid gap-3 border-y border-border py-4 sm:grid-cols-2"><div><dt className="text-sm text-muted-foreground">Nombre y apellidos</dt><dd className="break-words font-medium">{worker.full_name}</dd></div><div><dt className="text-sm text-muted-foreground">DNI/NIE</dt><dd className="font-medium">{worker.dni}</dd></div>{medical&&<div><dt className="text-sm text-muted-foreground">Ejercicio</dt><dd className="font-medium">{request.exercise_year}</dd></div>}</dl>
  {medical&&<fieldset className="space-y-4"><legend className="mb-3 text-xl font-medium">¿Deseas realizar el reconocimiento médico laboral ofrecido por la empresa?</legend>
   {request.is_legally_mandatory&&<p className="border-l-4 border-gold bg-secondary p-4">La empresa ha indicado un supuesto de vigilancia obligatoria. Tu decisión queda registrada; el personal autorizado gestionará las obligaciones aplicables.</p>}
   <RadioGroup value={choice} onValueChange={value=>{setChoice(value);setPreview(null);setRead(false);setConfirmed(false);setSignature(null);}} className="grid gap-3 sm:grid-cols-2" disabled={busy}>
    {[['accept','Sí, acepto.'],['decline','No, no deseo realizarlo.']].map(([value,label])=><Label key={value} htmlFor={`medical-${value}`} className="flex min-h-20 cursor-pointer items-center gap-3 rounded-md border-2 border-border bg-card p-4 text-base"><RadioGroupItem id={`medical-${value}`} value={value}/><span>{label}</span></Label>)}
   </RadioGroup>
   <p className="text-muted-foreground">No tienes que justificar tu elección. Puedes cambiarla posteriormente mediante una nueva declaración firmada.</p>
  </fieldset>}
  {!preview&&<div className="flex items-center gap-3"><Button className="h-auto min-h-14 whitespace-normal" disabled={busy||(medical&&!choice)} onClick={open}>{busy?<Loader2 className="animate-spin"/>:<FileText/>} Abrir documento personalizado</Button><InfoHint text="El documento se completa con los datos de tu ficha. Revisa las dos páginas antes de firmar."/></div>}
  {preview&&<><PdfReader url={preview.url} onRead={()=>setRead(true)}/>
   <p className="text-sm text-muted-foreground">Versión {preview.template_version} · La fecha y hora se añadirán al confirmar la firma.</p>
   <SignaturePad onChange={setSignature}/>
   <Label className="flex cursor-pointer items-start gap-3 border-y border-border py-5 text-base leading-relaxed"><Checkbox aria-label="Confirmo la lectura y declaración" checked={confirmed} onCheckedChange={v=>setConfirmed(v===true)} disabled={busy||!read} className="mt-1 shrink-0"/><span>{preview.declaration}</span></Label>
   {!read&&<p role="status" className="text-muted-foreground">Muestra y revisa todas las páginas del documento antes de confirmar.</p>}
   <div className="flex items-center gap-3"><Button disabled={busy||!signature||!confirmed||!read} onClick={sign} className="h-auto min-h-16 flex-1 whitespace-normal text-lg">{busy?<Loader2 className="animate-spin"/>:<ShieldCheck/>} {busy?'Guardando…':'Confirmar definitivamente la firma'}</Button><InfoHint text="Se guarda una copia con tu firma en ambas páginas, la fecha y hora del servidor y la declaración que has confirmado."/></div>
  </>}
 </div>;
}
