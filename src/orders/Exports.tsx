import { Download,FileText,Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
type Cell=string|number;
function download(bytes:BlobPart,mime:string,name:string){const url=URL.createObjectURL(new Blob([bytes],{type:mime}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function Exports({rows,name='Pedidos'}:{rows:Cell[][];name?:string}){
 const excel=async()=>{const {default:ExcelJS}=await import('exceljs');const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet('Pedidos');rows.forEach(r=>sheet.addRow(r));sheet.getRow(1).font={bold:true};sheet.columns.forEach((c,i)=>{c.width=i===0?48:22;});const bytes=await workbook.xlsx.writeBuffer();download(bytes,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',`${name}.xlsx`);};
 const pdf=async()=>{
  const {PDFDocument,StandardFonts}=await import('pdf-lib');const doc=await PDFDocument.create();const font=await doc.embedFont(StandardFonts.Helvetica);const bold=await doc.embedFont(StandardFonts.HelveticaBold);
  let page=doc.addPage([842,595]),y=550;const margin=35,width=772;
  page.drawText(name,{x:margin,y,size:18,font:bold});y-=32;
  const columnWidth=width/Math.max(1,rows[0]?.length||1);
  rows.forEach((row,ri)=>{
   const cells=row.map(value=>{const words=String(value).replace(/[^\x20-\xFF€]/g,' ').split(' ');const lines:string[]=[];let line='';for(const word of words){const next=line?line+' '+word:word;if(font.widthOfTextAtSize(next,10)>columnWidth-10&&line){lines.push(line);line=word;}else line=next;}lines.push(line);return lines;});const height=Math.max(...cells.map(c=>c.length))*14+10;
   if(y-height<35){page=doc.addPage([842,595]);y=550;}
   cells.forEach((cell,i)=>cell.forEach((text,j)=>page.drawText(text,{x:margin+i*columnWidth,y:y-j*14,size:10,font:ri===0?bold:font})));y-=height;
  });download(new Uint8Array(await doc.save()),'application/pdf',`${name}.pdf`);
 };
 return <div className="flex flex-wrap gap-2 orders-no-print"><Button variant="outline" onClick={()=>void excel()}><Download/>Excel</Button><Button variant="outline" onClick={()=>void pdf()}><FileText/>PDF</Button><Button variant="outline" onClick={()=>window.print()}><Printer/>Imprimir</Button></div>;
}