// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {PDFDocument,PDFName,PDFString,StandardFonts} from 'pdf-lib';
import {splitPayrollPdf,hashPdf,loadPlainPayrollPdf} from '@/portal/payroll-split';
async function fixture(){const pdf=await PDFDocument.create();pdf.addPage([200,400]);pdf.addPage([300,400]);pdf.addPage([400,400]);return new Uint8Array(await pdf.save());}
describe('isolated payroll PDFs',()=>{
 it('copies only selected pages in the expected order',async()=>{
  const raw=await fixture();const a=await PDFDocument.load(await splitPayrollPdf(raw,[1,3]));const b=await PDFDocument.load(await splitPayrollPdf(raw,[2]));
  expect(a.getPages().map(p=>p.getWidth())).toEqual([200,400]);expect(b.getPages().map(p=>p.getWidth())).toEqual([300]);
  expect((await PDFDocument.load(raw)).getPageCount()).toBe(3);
 });
 it('rejects duplicated, out-of-range or empty selections',async()=>{const raw=await fixture();for(const p of [[1,1],[4],[]])await expect(splitPayrollPdf(raw,p)).rejects.toThrow();});
 it('requires a plain PDF rather than carrying interactive content into a worker file',async()=>{const doc=await PDFDocument.create();doc.addPage();doc.catalog.set(PDFName.of('OpenAction'),PDFString.of('not a real action'));await expect(loadPlainPayrollPdf(await doc.save())).rejects.toThrow('interactivo');});
 it('allows empty annotation arrays emitted by ordinary PDF creators but not actual annotations',async()=>{const doc=await PDFDocument.create();const page=doc.addPage();page.drawText('Recibo de prueba',{font:await doc.embedFont(StandardFonts.Helvetica)});const raw=await doc.save();await expect(loadPlainPayrollPdf(raw)).resolves.toBeTruthy();page.node.set(PDFName.of('Annots'),doc.context.obj([{Type:'Annot',Subtype:'Text',Rect:[0,0,10,10]}]));await expect(loadPlainPayrollPdf(await doc.save())).rejects.toThrow('interactivo');});
 it('hashes bytes consistently and detects modified data',async()=>{const raw=await fixture();const before=await hashPdf(raw);expect(before).toMatch(/^[a-f0-9]{64}$/);expect(await hashPdf(raw)).toBe(before);raw[10]^=1;expect(await hashPdf(raw)).not.toBe(before);});
});
