import { PDFArray, PDFDocument, PDFName } from 'pdf-lib';

/** Only plain paginated documents, not portfolios, interactive forms or annotated pages.
 * A digitally signed source must be handled individually by the gestor; splitting would invalidate its signature.
 */
export async function loadPlainPayrollPdf(bytes:Uint8Array){
 const src=await PDFDocument.load(bytes);
 if(src.catalog.has(PDFName.of('Names'))||src.catalog.has(PDFName.of('OpenAction'))||
    src.catalog.has(PDFName.of('AA'))||src.catalog.has(PDFName.of('AcroForm'))||
    src.getPages().some(p=>{const key=PDFName.of('Annots');const a=p.node.lookup(key);return p.node.has(PDFName.of('AA'))||(p.node.has(key)&&(!(a instanceof PDFArray)||a.size()>0));})){
  throw new Error('El PDF contiene formularios, firmas, anotaciones o contenido interactivo. Pide al gestor un PDF plano o nóminas individuales.');
 }
 return src;
}
export async function hashPdf(bytes:Uint8Array){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes)))).map(v=>v.toString(16).padStart(2,'0')).join('');
}
export async function splitPayrollPdf(bytes:Uint8Array,pages:number[]){
 const src=await loadPlainPayrollPdf(bytes),out=await PDFDocument.create();
 if(!pages.length||new Set(pages).size!==pages.length||pages.some(p=>!Number.isInteger(p)||p<1||p>src.getPageCount())) throw new Error('Páginas no válidas.');
 const copies=await out.copyPages(src,pages.map(p=>p-1));
 copies.forEach(p=>out.addPage(p));
 return new Uint8Array(await out.save());
}
