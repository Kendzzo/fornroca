import {describe,it,expect} from 'vitest';
import {PDFDocument,PDFName,StandardFonts} from 'pdf-lib';
import {makePersonalManual} from '@/portal/personal-manual';
async function fixture(){const pdf=await PDFDocument.create();const p=pdf.addPage([300,400]);const font=await pdf.embedFont(StandardFonts.Helvetica);p.drawText('Contenido original',{x:20,y:200,font});pdf.addPage([400,500]);return pdf;}
describe('personalized consultation copy of a shared manual',()=>{
 it('prepends a cover without changing the source or deleting pages',async()=>{
  const original=await (await fixture()).save();const snapshot=original.slice();const output=await makePersonalManual(original,{full_name:'María de Prueba'},7);
  const doc=await PDFDocument.load(output);expect(doc.getPageCount()).toBe(3);expect(doc.getPage(1).getSize()).toEqual({width:300,height:400});expect(doc.getPage(2).getSize()).toEqual({width:400,height:500});expect(original).toEqual(snapshot);
 });
 it('does not personalize if the name is missing',async()=>{const original=await (await fixture()).save();await expect(makePersonalManual(original,{full_name:' '},1)).rejects.toThrow();});
 it('leaves protected and interactive PDFs unmodified',async()=>{const pdf=await fixture();pdf.catalog.set(PDFName.of('Perms'),pdf.context.obj({}));await expect(makePersonalManual(await pdf.save(),{full_name:'Persona ficticia'},1)).rejects.toThrow();});
});
