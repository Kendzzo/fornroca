import { useEffect, useRef, useState } from 'react';
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, Loader2, ExternalLink } from 'lucide-react';
GlobalWorkerOptions.workerSrc = workerUrl;
export function PdfReader(props:{url:string;onRead?:()=>void}) {
 return <PdfReaderContent key={props.url} {...props}/>;
}
function PdfReaderContent({url,onRead}:{url:string;onRead?:()=>void}) {
 const canvas=useRef<HTMLCanvasElement>(null),container=useRef<HTMLDivElement>(null);
 const [pdf,setPdf]=useState<PDFDocumentProxy|null>(null),[page,setPage]=useState(1),[width,setWidth]=useState(600),[error,setError]=useState(false),[loading,setLoading]=useState(true);
 const read=useRef(onRead);read.current=onRead;
 const renderedPages=useRef(new Set<number>());
 useEffect(()=>{
  setPage(1);setPdf(null);setLoading(true);setError(false);renderedPages.current.clear();
  const task=getDocument({url,isEvalSupported:false});let live=true;
  task.promise.then(p=>{if(live)setPdf(p)}).catch(()=>{if(live)setError(true)});
  return()=>{live=false;void task.destroy()};
 },[url]);
 useEffect(()=>{
  const element=container.current;if(!element)return;
  const observer=new ResizeObserver(entries=>setWidth(entries[0].contentRect.width));observer.observe(element);return()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  if(!pdf||!canvas.current)return;
  const target=canvas.current;let cancelled=false;let renderTask:ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']>|undefined;
  setLoading(true);
  pdf.getPage(page).then(async p=>{
   if(cancelled)return;
   const viewport=p.getViewport({scale:Math.max(1,width)/p.getViewport({scale:1}).width});
   const ratio=Math.min(window.devicePixelRatio||1,2);
   target.width=Math.floor(viewport.width*ratio);target.height=Math.floor(viewport.height*ratio);
   const context=target.getContext('2d');if(!context)throw new Error('Canvas no disponible');
   renderTask=p.render({canvasContext:context,viewport,transform:[ratio,0,0,ratio,0,0]});await renderTask.promise;
   if(!cancelled){setLoading(false);renderedPages.current.add(page);if(renderedPages.current.size===pdf.numPages)read.current?.();}
  }).catch(e=>{if(!cancelled&&e.name!=='RenderingCancelledException')setError(true)});
  return()=>{cancelled=true;renderTask?.cancel();};
 },[pdf,page,width]);
 return <div ref={container} className="min-w-0 space-y-3" aria-label="Documento PDF personalizado">
  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
   <div className="flex items-center gap-2">
    <Button variant="outline" size="icon" aria-label="Página anterior" disabled={page===1} onClick={()=>setPage(p=>p-1)}><ChevronLeft/></Button>
    <span className="min-w-24 text-center text-sm">{page} / {pdf?.numPages??'…'}</span>
    <Button variant="outline" size="icon" aria-label="Página siguiente" disabled={!pdf||page===pdf.numPages} onClick={()=>setPage(p=>p+1)}><ChevronRight/></Button>
   </div>
   <Button asChild variant="outline"><a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink/> Abrir en grande</a></Button>
  </div>
  {loading&&!error&&<p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin"/> Cargando documento…</p>}
  {error?<p role="alert" className="text-destructive">No se puede mostrar aquí. Abre el PDF en grande o vuelve a intentarlo.</p>:<canvas ref={canvas} className="block h-auto w-full border border-border" aria-label={`Página ${page} del documento`}/>}
 </div>;
}
