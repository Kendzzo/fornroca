import {describe,it,expect} from 'vitest';
import {buildOverview,type OverviewInputs} from '@/portal/admin-overview';
const w={id:'w',full_name:'Persona ficticia',establishment:'Tienda ficticia',active:true,is_master:false,birth_code:'111111',contract_path:'w/contract.pdf',requires_food_certificate:true};
const empty:OverviewInputs={workers:[w],requests:[],templates:[],sigs:[],files:[],manual:[{doc_key:'manual',version:1,file_path:'manual/test.pdf'}],payrolls:[],vacation:null,year:2027};
const request=(doc_type:string,status:string)=>({id:doc_type,worker_id:w.id,doc_type,status,exercise_year:doc_type==='medical'?2027:null,assigned_at:'2027-01-01',template_id:doc_type,signed_at:null,signed_document_path:null,signed_document_hash:null});
const templ=(doc_type:string)=>({id:doc_type,doc_type,is_active:true});
describe('admin overview evidence rules',()=>{
 it('excludes owner and departures; keeps pending pre-registration',()=>{
  const rows=buildOverview({...empty,workers:[w,{...w,id:'master',is_master:true},{...w,id:'left',active:false},{...w,id:'pending',active:false,birth_code:'PENDING'}]});
  expect(rows.map(r=>r.worker.id)).toEqual(['w','pending']);
 });
 it('never counts an unavailable source, a missing assignment or manual read as a completed signature',()=>{
  const row=buildOverview(empty)[0];expect(row.cells.manual.tone).toBe('na');expect(row.cells.cameras.tone).toBe('unknown');expect(row.cells.chosen.tone).toBe('unknown');expect(row.cells.company.tone).toBe('unknown');expect(row.cells.contract.tone).toBe('done');
 });
 it('separates active signature from historical, incomplete and pending evidence',()=>{
  const signed={...request('cameras','signed'),signed_at:'2027-01-02T00:00:00Z',signed_document_path:'w/current.pdf',signed_document_hash:'current'};
  const sig={worker_id:w.id,request_id:'cameras',doc_key:'cameras',doc_version:'1',signed_at:'2027-01-02',signature_path:'w/ink',signed_pdf_path:'w/current.pdf',signed_pdf_hash:'current'};
  const v={...empty,requests:[signed,request('medical','pending_response'),request('rotation','pending_signature')],templates:['cameras','medical','rotation'].map(templ),sigs:[sig]};
  const row=buildOverview(v)[0];expect(row.cells.cameras.tone).toBe('done');expect(row.cells.medical.tone).toBe('worker');expect(row.cells.rotation.tone).toBe('worker');expect(row.workerActions).toBe(2);
  expect(buildOverview({...v,sigs:[{...sig,request_id:'old'}]})[0].cells.cameras.tone).toBe('unknown');
  expect(buildOverview({...v,templates:[{...templ('cameras'),id:'new'},templ('medical'),templ('rotation')]})[0].cells.cameras.tone).toBe('unknown');
 });
 it('counts valid certificates only; distinguishes review and no requirement',()=>{
  const v={...empty,requests:[request('carnet','validated')]};
  expect(buildOverview(v)[0].cells.carnet.tone).toBe('unknown');
  expect(buildOverview({...v,files:[{worker_id:w.id,kind:'carnet',path:'w/c.pdf',validation_status:'validated',replaced_by:null}]})[0].cells.carnet.tone).toBe('done');
  expect(buildOverview({...v,requests:[request('carnet','pending_review')]})[0].cells.carnet.tone).toBe('admin');
  expect(buildOverview({...v,workers:[{...w,requires_food_certificate:false}]})[0].cells.carnet.tone).toBe('na');
 });
 it('keeps selected but unapproved vacations separate from missing and approved',()=>{
  const vacation={year:2027,today:'2027-01-02',active:true,blocked:[],workers:[{id:w.id,name:w.full_name,establishment:null,active:true,request:{start:'2027-05-01',end:'2027-05-15',status:'pending' as const,version:1,note:null},company:[{start:'2027-06-01',end:'2027-06-16'}]}]};
  const v={...empty,vacation};const row=buildOverview(v)[0];
  expect(row.cells.chosen.label).toBe('Elegidas · por aprobar');expect(row.cells.chosen.tone).toBe('admin');expect(row.cells.company.tone).toBe('done');
  expect(buildOverview({...v,vacation:{...vacation,workers:[{...vacation.workers[0],request:{...vacation.workers[0].request,status:'approved'}}]}})[0].cells.chosen.tone).toBe('done');
  expect(buildOverview({...v,vacation:{...vacation,workers:[{...vacation.workers[0],request:null}]}})[0].cells.chosen.tone).toBe('worker');
  expect(buildOverview({...v,vacation:{...vacation,active:false}})[0].cells.chosen.tone).toBe('unknown');
 });
 it('uses the latest actual payroll period rather than assuming a month',()=>{
  const v={...empty,payrolls:[{worker_id:w.id,period:'2026-11-01',storage_path:'w/nov.pdf'},{worker_id:'other',period:'2026-12-01',storage_path:'other/dec.pdf'}]};
  expect(buildOverview(v)[0].cells.payroll.tone).toBe('admin');
  expect(buildOverview({...v,payrolls:null})[0].cells.payroll.tone).toBe('unknown');
 });
});
