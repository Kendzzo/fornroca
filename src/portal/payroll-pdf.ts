import { PDFDocument } from 'pdf-lib';
import {hashPdf,loadPlainPayrollPdf} from './payroll-split';
export {hashPdf,splitPayrollPdf} from './payroll-split';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {matchPayrollPages, type PayrollWorker, type PageMatch} from './payroll-plan';
GlobalWorkerOptions.workerSrc=workerUrl;
export const MAX_PAYROLL_BYTES=50*1024*1024;
export const MAX_PAYROLL_PAGES=300;
export async function inspectPayrollPdf(bytes:Uint8Array, workers:PayrollWorker[]):Promise<{pages:PageMatch[];sourceHash:string}>{
 if(bytes.byteLength<5||bytes.byteLength>MAX_PAYROLL_BYTES||new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw new Error('Selecciona un PDF válido de hasta 50 MB.');
 await loadPlainPayrollPdf(bytes);
 const task=getDocument({data:bytes.slice(),isEvalSupported:false});
 try {
   const pdf=await task.promise;
   if(pdf.numPages<1||pdf.numPages>MAX_PAYROLL_PAGES)throw new Error('El PDF debe contener de 1 a 300 páginas.');
   const texts:string[]=[];
   for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i);const result=await page.getTextContent();texts.push(result.items.map(item=>'str' in item?item.str:'').join(' '));page.cleanup();}
   return {pages:matchPayrollPages(texts,workers),sourceHash:await hashPdf(bytes)};
 } finally {await task.destroy();}
}

/** Publish a high-resolution visual copy, not the shared PDF or copied PDF object graph.
 * This drops hidden resources, attachments, metadata and unused page objects.
 * Signed/interactive sources are rejected by loadPlainPayrollPdf; original signed documents require individual handling.
 */
export async function renderPayrollForWorker(bytes:Uint8Array,pages:number[]){
 await loadPlainPayrollPdf(bytes);
 const task=getDocument({data:bytes.slice(),isEvalSupported:false});
 const out=await PDFDocument.create();
 out.setTitle('Nómina - copia visual');
 out.setCreator('Forn Roca');
 out.setProducer('Forn Roca');
 out.setCreationDate(new Date(0));out.setModificationDate(new Date(0));
 try {
  const pdf=await task.promise;
  if(!pages.length||new Set(pages).size!==pages.length||pages.some(p=>!Number.isInteger(p)||p<1||p>pdf.numPages))throw new Error('Páginas no válidas.');
  for(const n of pages){
   const page=await pdf.getPage(n);const original=page.getViewport({scale:1});const viewport=page.getViewport({scale:3});
   const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   if(canvas.width*canvas.height>20_000_000)throw new Error('Una página es demasiado grande para reproducirla con calidad.');
   try{
    const context=canvas.getContext('2d',{alpha:false});if(!context)throw new Error('Visor no disponible.');
    await page.render({canvasContext:context,viewport,background:'#fff'}).promise;
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('No se pudo reproducir la página.')),'image/png'));
    const img=await out.embedPng(new Uint8Array(await blob.arrayBuffer()));
    const target=out.addPage([original.width,original.height]);target.drawImage(img,{x:0,y:0,width:original.width,height:original.height});
   } finally {canvas.width=0;canvas.height=0;page.cleanup();}
  }
  return new Uint8Array(await out.save());
 } finally {await task.destroy();}
}
