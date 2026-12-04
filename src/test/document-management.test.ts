// @vitest-environment node
import {describe,it,expect,vi} from 'vitest';
import {PDFDocument,StandardFonts} from 'pdf-lib';
import {PNG} from 'pngjs';
import {generateMedicalPdf,personalizeCorporatePdf,signCorporatePdf,madridDateTime,sha256Hex,inspectCorporateTemplate} from '../../supabase/functions/_shared/document-pdf';
import {decodeSignature,inspectFile} from '../../supabase/functions/_shared/document-validation';
vi.mock('@/integrations/supabase/client',()=>({supabase:{}}));
import {isDocumentComplete,currentRequests} from '@/portal/management';
import type {DocumentRequest} from '@/portal/management';
const worker={id:'00000000-0000-4000-8000-000000000001',full_name:'María Núria Cornejo',dni:'12345678Z'};
const corporate={company_name:'FornRoca',tax_id:'40366886T',representative_name:'Raúl Oya Cornejo',address:'Server, 18, Palol d’Onyar, Girona',territory:'Girona'};
function ink(empty=false){const p=new PNG({width:300,height:100});if(!empty)for(let x=30;x<250;x++)for(let y=20;y<26;y++){const offset=((x%60)+y)*300*4+x*4;p.data[offset+3]=255;}return new Uint8Array(PNG.sync.write(p));}
async function template(){const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica);for(const n of [1,2]){const page=pdf.addPage([595.2756,841.8898]);page.drawText('Original legal clause',{x:40,y:600,font,size:10});for(const [key,y] of [['nombre',700],['dni',680],['fecha',180]] as const){const field=pdf.getForm().createTextField(key==='fecha'?`fecha_firma_${n}`:`trabajador_${key}_${n}`);field.addToPage(page,{x:280,y,width:267,height:14,font});}}return pdf.save();}
describe('document management rules',()=>{
 it('a signed NO medical response counts as completed',()=>expect(isDocumentComplete({doc_type:'medical',status:'responded',choice:'decline'})).toBe(true));
 it('an uploaded certificate awaiting review is not validated',()=>expect(isDocumentComplete({doc_type:'carnet',status:'pending_review',choice:null})).toBe(false));
 it('a rejected certificate is not complete',()=>expect(isDocumentComplete({doc_type:'carnet',status:'rejected',choice:null})).toBe(false));
 it('a validated certificate is complete',()=>expect(isDocumentComplete({doc_type:'carnet',status:'validated',choice:null})).toBe(true));
 it('selects the current medical exercise without removing history',()=>{const records=[{id:'2026',doc_type:'medical',exercise_year:2026,assigned_at:'2026-01-01'},{id:'2027',doc_type:'medical',exercise_year:2027,assigned_at:'2027-01-01'}] as DocumentRequest[];expect(currentRequests(records).map(r=>r.id)).toEqual(['2027']);expect(records).toHaveLength(2);});
 it('omits the certificate obligation when it does not apply',()=>expect(currentRequests([{doc_type:'carnet',id:'certificate',assigned_at:'2026-01-01'}] as DocumentRequest[],false)).toHaveLength(0));
 it('shows Madrid winter server time including seconds',()=>expect(madridDateTime(new Date('2026-12-02T12:42:03Z'))).toBe('02/12/2026 — 13:42:03'));
 it('shows Madrid summer server time including seconds',()=>expect(madridDateTime(new Date('2026-07-01T12:42:03Z'))).toBe('01/07/2026 — 14:42:03'));
 it('rejects an empty transparent signature',()=>expect(()=>decodeSignature(`data:image/png;base64,${Buffer.from(ink(true)).toString('base64')}`)).toThrow('EMPTY_SIGNATURE'));
 it('accepts a drawn signature without collecting dynamics',()=>expect(decodeSignature(`data:image/png;base64,${Buffer.from(ink()).toString('base64')}`)).toEqual(ink()));
 it('rejects bytes disguised as a PDF by extension',async()=>await expect(inspectFile(new TextEncoder().encode('fake.pdf'),20)).rejects.toThrow('UNSUPPORTED_FORMAT'));
 it('enforces the configured certificate size',async()=>await expect(inspectFile(new Uint8Array(1024*1024+1),1)).rejects.toThrow('FILE_SIZE'));
 it('accepts a structurally valid PDF',async()=>expect((await inspectFile(await template(),20)).mime).toBe('application/pdf'));
 it('verifies all six AcroForm names',async()=>expect((await inspectCorporateTemplate(await template())).sort()).toEqual(['fecha_firma_1','fecha_firma_2','trabajador_dni_1','trabajador_dni_2','trabajador_nombre_1','trabajador_nombre_2']));
 it('personalizes both languages while leaving the effective date blank',async()=>{const bytes=await personalizeCorporatePdf({bytes:await template(),worker});const pdf=await PDFDocument.load(bytes);for(const n of [1,2]){expect(pdf.getForm().getTextField(`trabajador_nombre_${n}`).getText()).toBe(worker.full_name);expect(pdf.getForm().getTextField(`trabajador_dni_${n}`).getText()).toBe(worker.dni);expect(pdf.getForm().getTextField(`fecha_firma_${n}`).getText()??'').toBe('');}});
 it('flattens both signed corporate pages and yields repeatable hashes for retries',async()=>{const input={bytes:await template(),worker,signedAt:new Date('2026-12-02T12:42:03Z'),signaturePng:ink()};const a=await signCorporatePdf('cameras',input),b=await signCorporatePdf('cameras',input);const pdf=await PDFDocument.load(a);expect(pdf.getPageCount()).toBe(2);expect(pdf.getForm().getFields()).toHaveLength(0);expect(await sha256Hex(a)).toBe(await sha256Hex(b));});
 it('generates independent bilingual medical PDFs for both choices and years',async()=>{const base={worker,corporate,exerciseYear:2026,templateVersion:1,logoPng:ink(),corporateSignaturePng:ink(),legallyMandatory:false};const yes=await generateMedicalPdf({...base,choice:'accept'}),no=await generateMedicalPdf({...base,choice:'decline'}),next=await generateMedicalPdf({...base,choice:'accept',exerciseYear:2027});expect((await PDFDocument.load(no)).getPageCount()).toBe(2);expect(await sha256Hex(yes)).not.toBe(await sha256Hex(no));expect(await sha256Hex(yes)).not.toBe(await sha256Hex(next));});
});
