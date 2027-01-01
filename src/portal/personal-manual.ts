import { PDFDocument, PDFName, PDFArray, StandardFonts, rgb } from 'pdf-lib';

export interface ManualRecipient { full_name:string; }
export async function makePersonalManual(source:Uint8Array,recipient:ManualRecipient,version:number){
 const name=recipient.full_name.trim();
 if(!name||!Number.isInteger(version)||version<1)throw new Error('Identidad o versión no disponible.');
 const src=await PDFDocument.load(source);
 // Preserve original signed / interactive documents; caller presents them without modification.
 if(src.catalog.has(PDFName.of('AcroForm'))||src.catalog.has(PDFName.of('Perms'))||src.catalog.has(PDFName.of('Names'))||src.catalog.has(PDFName.of('OpenAction'))||src.catalog.has(PDFName.of('AA'))||
    src.getPages().some(p=>{const key=PDFName.of('Annots');const a=p.node.lookup(key);return p.node.has(PDFName.of('AA'))||(p.node.has(key)&&(!(a instanceof PDFArray)||a.size()>0));}))
    throw new Error('Documento original protegido o interactivo.');
 if(!src.getPageCount())throw new Error('El manual no contiene páginas.');
 const out=await PDFDocument.create();const p=out.addPage([595.28,841.89]); const font=await out.embedFont(StandardFonts.Helvetica);const bold=await out.embedFont(StandardFonts.HelveticaBold);
 const ink=rgb(.15,.16,.17),muted=rgb(.32,.33,.34);
 const left=48, width=499;
 const wrap=(s:string)=>{const lines:string[]=[];let line='';for(const word of s.split(/\s+/)){const next=line?line+' '+word:word;if(bold.widthOfTextAtSize(next,20)>width){if(line)lines.push(line);line=word;}else{line=next;}}if(line)lines.push(line);return lines;};
 p.drawText('FORN ROCA',{x:left,y:770,font:bold,size:16,color:ink});
 p.drawText('MANUAL DEL TRABAJADOR',{x:left,y:725,font:bold,size:21,color:ink});
 p.drawText('Copia de consulta personalizada',{x:left,y:695,font,size:14,color:muted});
 p.drawLine({start:{x:left,y:670},end:{x:left+width,y:670},thickness:1,color:muted});
 p.drawText('Destinatario/a:',{x:left,y:630,font,size:12,color:muted});
 let y=595;for(const line of wrap(name)){if(y<200)throw new Error('El nombre no cabe en la portada.');const size=Math.min(20,width/bold.widthOfTextAtSize(line,1));if(size<8)throw new Error('El nombre no cabe en la portada.');p.drawText(line,{x:left,y,font:bold,size,color:ink});y-=28;}
 p.drawText('Versión del manual: '+version,{x:left,y:y-30,font,size:12,color:ink});
 p.drawText('El documento original se reproduce a continuación.',{x:left,y:y-60,font,size:12,color:muted});
 p.drawText('Esta portada identifica la copia, no constituye una firma.',{x:left,y:y-83,font,size:12,color:muted});
 for(const page of await out.copyPages(src,src.getPageIndices()))out.addPage(page);
 out.setTitle('Manual del trabajador - copia de consulta');
 return new Uint8Array(await out.save());
}
