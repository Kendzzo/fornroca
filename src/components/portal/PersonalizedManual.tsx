import {useEffect,useRef,useState} from 'react';
import {supabase} from '@/integrations/supabase/client';
import type {Tables} from '@/integrations/supabase/types';
import {Button} from '@/components/ui/button';
import {FileText,Download,Loader2,X} from 'lucide-react';
import {PdfReader} from './PdfReader';
import {openPrivateFile} from '@/portal/files';
import {makePersonalManual} from '@/portal/personal-manual';

export function PersonalizedManual({worker,manual}:{worker:Pick<Tables<'workers'>,'id'|'full_name'>;manual:Tables<'portal_documents'>}){
 const ref=useRef<string|null>(null),generation=useRef(0);
 const [url,setUrl]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const clear=()=>{generation.current++;if(ref.current)URL.revokeObjectURL(ref.current);ref.current=null;setUrl(null);setBusy(false);};
 useEffect(()=>()=>{generation.current++;if(ref.current)URL.revokeObjectURL(ref.current);ref.current=null;},[worker.id,manual.doc_key,manual.version,manual.file_path]);
 async function open(){
  clear();setBusy(true);setError('');const run=++generation.current;
  try{
   const {data,error}=await supabase.storage.from('portal-documents').download(manual.file_path);
   if(error||!data)throw new Error('No se pudo abrir el manual.');
   const bytes=await makePersonalManual(new Uint8Array(await data.arrayBuffer()),worker,manual.version);
   if(run!==generation.current)return;
   const next=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}));ref.current=next;setUrl(next);
  }catch{if(run===generation.current)setError('No se pudo crear una copia nominativa sin alterar el original. Puedes consultar el documento original, identificado para ti en esta ficha.');}
  finally{if(run===generation.current)setBusy(false);}
 }
 return <div className="space-y-3 rounded-md border border-border p-4">
  <p className="text-sm font-medium">Copia de consulta de {worker.full_name}</p>
  <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={()=>void open()}>{busy?<Loader2 className="animate-spin"/>:<FileText/>} Consultar manual personalizado</Button><Button variant="ghost" onClick={()=>openPrivateFile(manual.file_path,'portal-documents')}>Consultar original</Button></div>
  {error&&<p role="status" className="text-sm text-muted-foreground">{error}</p>}
  {url&&<div className="space-y-3"><div className="flex flex-wrap gap-2 justify-between"><Button asChild variant="outline"><a href={url} download="Manual-personalizado.pdf"><Download/> Descargar copia</a></Button><Button variant="ghost" onClick={clear}><X/> Cerrar</Button></div><PdfReader url={url}/></div>}
 </div>;
}
