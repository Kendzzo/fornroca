import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Treballadors from '@/pages/Treballadors';

const api=vi.hoisted(()=>({getUser:vi.fn(),signOut:vi.fn(),setSession:vi.fn(),from:vi.fn(),invoke:vi.fn(),rpc:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{getUser:api.getUser,signOut:api.signOut,setSession:api.setSession},from:api.from,rpc:api.rpc,functions:{invoke:api.invoke}}}));
vi.mock('@/components/portal/AdminPanel',()=>({AdminPanel:()=> <div>Administración de prueba</div>}));
vi.mock('@/components/portal/ContractView',()=>({ContractView:()=> <div>Contrato de prueba</div>}));
vi.mock('@/components/portal/DocumentsView',()=>({DocumentsView:()=> <div>Documentos de prueba</div>}));
vi.mock('@/components/portal/InfoHint',()=>({InfoHint:()=>null}));
const worker={id:'fixture-worker',full_name:'Persona ficticia',active:true,contract_path:'fixture.pdf',establishment:'Tienda de prueba',requires_food_certificate:true};
const reqs=[
 {id:'a',doc_type:'cameras',status:'signed',assigned_at:'2026-01-02'},
 {id:'b',doc_type:'rotation',status:'pending_signature',assigned_at:'2026-01-02'},
 {id:'c',doc_type:'medical',status:'responded',assigned_at:'2026-01-02',choice:'decline'},
 {id:'d',doc_type:'carnet',status:'pending_review',assigned_at:'2026-01-02'}
];
function fixture({w=worker,admin=false,requests=reqs,readError=false}={}) {
 api.getUser.mockResolvedValue({data:{user:{id:'fixture-session'}},error:null});
 api.invoke.mockResolvedValue({data:{ok:true},error:null});
 api.rpc.mockResolvedValue({data:false,error:null});
 api.from.mockImplementation((table:string)=>{
   const response=table==='workers'?{data:w,error:null}:table==='user_roles'?{data:admin?[{role:'admin'}]:[],error:null}:{data:requests,error:readError?new Error('offline'):null};
   const chain={select:()=>chain,eq:()=>chain,maybeSingle:async()=>response,then:(resolve:(v:unknown)=>void)=>Promise.resolve(response).then(resolve)};
   return chain;
 });
}
beforeEach(()=>{vi.clearAllMocks();fixture();api.signOut.mockResolvedValue({error:null});});
afterEach(cleanup);
describe('worker portal workspace (synthetic mock, no network)',()=>{
 it('shows personal overview, real progress categories and no unauthorized admin tile',async()=>{
   render(<Treballadors/>);await screen.findByText('Persona ficticia');await screen.findByText('2 de 4 completados');
   expect(screen.getByText('1 por hacer')).toBeInTheDocument();expect(screen.getByText('1 en revisión')).toBeInTheDocument();
   expect(screen.queryByRole('button',{name:/Administración/})).toBeNull();
   expect(screen.getByRole('link',{name:/Mis vacaciones/})).toHaveAttribute('href','https://calendariofornroca.lovable.app');
   fireEvent.click(screen.getByRole('button',{name:/Mi contrato/}));expect(screen.getByText('Contrato de prueba')).toBeInTheDocument();
 });
 it('never shows all complete if the document sync failed',async()=>{
   api.invoke.mockResolvedValue({data:null,error:new Error('offline')});
   render(<Treballadors/>);await screen.findByText('Estado no comprobado');
   expect(screen.queryByText('Todo al día')).toBeNull();
 });
 it('reports absent obligations rather than showing all complete',async()=>{
   fixture({requests:reqs.slice(0,1)});render(<Treballadors/>);await screen.findByText('1 de 4 completados');
   expect(screen.getByText('3 por comprobar')).toBeInTheDocument();
 });
 it('only displays admin access for an authenticated admin role',async()=>{
   fixture({admin:true});render(<Treballadors/>);await screen.findByText('Persona ficticia');
   fireEvent.click(screen.getByRole('button',{name:/Administración/}));expect(screen.getByText('Administración de prueba')).toBeInTheDocument();
 });
 it('shows payroll but never reads files or metadata before verified access',async()=>{
   render(<Treballadors/>);await screen.findByText('Persona ficticia');
   fireEvent.click(screen.getByRole('button',{name:/Mis nóminas/}));await screen.findByText(/pendiente de habilitar el acceso de seguridad adicional/);
   expect(api.rpc).toHaveBeenCalledWith('can_access_payrolls');
   expect(api.from).not.toHaveBeenCalledWith('worker_payrolls');
 });
 it('rejects inactive worker session',async()=>{
   fixture({w:{...worker,active:false}});render(<Treballadors/>);await screen.findByRole('alert');
   expect(screen.queryByText('Persona ficticia')).toBeNull();
 });
 it('checks authenticated session errors rather than displaying private data',async()=>{
   api.getUser.mockResolvedValue({data:{user:null},error:new Error('offline')});
   render(<Treballadors/>);await screen.findByRole('alert');expect(screen.queryByText('Persona ficticia')).toBeNull();
 });
 it('does not silently proceed if exchanging login credentials fails',async()=>{
   api.getUser.mockResolvedValue({data:{user:null},error:{name:'AuthSessionMissingError'}});
   api.invoke.mockResolvedValue({data:{ok:true,access_token:'fixture',refresh_token:'fixture'},error:null});
   api.setSession.mockResolvedValue({data:{session:null},error:new Error('fixture rejection')});
   render(<Treballadors/>);await screen.findByRole('button',{name:/Entrar/});
   fireEvent.change(screen.getByLabelText('1. Tu DNI'),{target:{value:'TEST0001'}});
   fireEvent.change(screen.getByLabelText('Día'),{target:{value:'01'}});
   fireEvent.change(screen.getByLabelText('Mes'),{target:{value:'01'}});
   fireEvent.change(screen.getByLabelText('Año'),{target:{value:'1990'}});
   fireEvent.click(screen.getByRole('button',{name:/Entrar/}));
   await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('No se pudo iniciar la sesión'));
 });
});
