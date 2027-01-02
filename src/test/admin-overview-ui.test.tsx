import {afterEach,describe,it,expect,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {AdminOverview} from '@/components/portal/AdminOverview';
import type {Tables} from '@/integrations/supabase/types';
vi.mock('@/integrations/supabase/client',()=>({supabase:{from:(name:string)=>{
 const rows=name==='document_requests'?[{id:'m',worker_id:'a',doc_type:'medical',status:'pending_response',exercise_year:2027,assigned_at:'2027-01-01',template_id:'template-med',signed_at:null,signed_document_path:null,signed_document_hash:null}]:name==='document_templates'?[{id:'template-med',doc_type:'medical',is_active:true}]:name==='portal_documents'?[{doc_key:'manual',version:1,file_path:'manual.pdf'}]:[];
 const response={data:rows,error:null};const chain={select:()=>chain,eq:()=>chain,then:(resolve:(r:unknown)=>void)=>Promise.resolve(response).then(resolve)};return chain;
}}}));
vi.mock('@/portal/vacations-api',()=>({liveVacationApi:{admin:async()=>({active:false,year:2027,workers:[],blocked:[]})}}));
const a={id:'a',full_name:'Persona Uno',active:true,is_master:false,birth_code:'111111',contract_path:'a/contract.pdf',requires_food_certificate:false,establishment:'Tienda ficticia'} as Tables<'workers'>;
const b={...a,id:'b',full_name:'Persona Dos',contract_path:null};
afterEach(cleanup);
describe('admin overview interface using synthetic records',()=>{
 it('shows the table, status labels and actual filters without displaying secret fields',async()=>{
  render(<AdminOverview workers={[a,b,{...a,id:'m',full_name:'Dueño',is_master:true}]} sigs={[]} files={[]} onRefresh={async()=>{}}/>);
  const table=await screen.findByRole('table');expect(within(table).getByText('Persona Uno')).toBeInTheDocument();expect(within(table).getByText('Persona Dos')).toBeInTheDocument();expect(within(table).queryByText('Dueño')).toBeNull();
  expect(within(table).getByText('Falta respuesta')).toBeInTheDocument();expect(within(table).getByText('Archivado')).toBeInTheDocument();expect(within(table).getByText('Falta contrato')).toBeInTheDocument();
  expect(within(table).queryByText('111111')).toBeNull();expect(screen.getByText(/calendario de .* aún no está activo/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:/Pedir al trabajador/}));expect(within(table).getByText('Persona Uno')).toBeInTheDocument();expect(within(table).queryByText('Persona Dos')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:/Plantilla actual/}));fireEvent.change(screen.getByRole('textbox',{name:'Buscar trabajador por nombre'}),{target:{value:'Dos'}});expect(within(table).queryByText('Persona Uno')).toBeNull();expect(within(table).getByText('Persona Dos')).toBeInTheDocument();
 });
});
