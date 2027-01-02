import {afterEach,describe,it,expect,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {ScheduleAdmin} from '@/components/portal/ScheduleAdmin';
import type {Tables} from '@/integrations/supabase/types';
const worker={id:'a',full_name:'Persona ficticia',active:true,is_master:false} as Tables<'workers'>;
const fixture={worker_id:'a',revision:1,effective_from:'2090-01-01',contract_minutes:240,contract_basis:'Contrato ficticio',home_store:null,shifts:[{day:1,store:null,start:960,end:1200,next_day:false,break:0}],planned_minutes:240,state:'draft',created_at:'2027-01-01'};
const api=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:api}));
afterEach(()=>{cleanup();vi.clearAllMocks()});
describe('schedule administrator view',()=>{
 it('shows known contract times, missing site and preserves draft until all fields are set',async()=>{
  api.rpc.mockImplementation(async (name:string)=>name==='work_schedule_admin_list'?{data:[fixture],error:null}:{data:{ok:true},error:null});
  render(<ScheduleAdmin workers={[worker]}/>);await screen.findByText('Persona ficticia');expect(screen.getAllByText('4 h').length).toBeGreaterThan(0);expect(screen.getByText(/16:00–20:00/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Editar horario'}));
  expect(screen.getByRole('button',{name:'Confirmar horario'})).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Tienda turno 1'),{target:{value:'font_polvora'}});
  expect(screen.getByRole('button',{name:'Confirmar horario'})).not.toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Guardar borrador'}));
  await screen.findByText('Borrador guardado.');
  expect(api.rpc).toHaveBeenCalledWith('work_schedule_save',expect.objectContaining({p:expect.objectContaining({worker_id:'a',expected_revision:1,state:'draft',contract_minutes:240})}));
 });
 it('does not present an unavailable backend as empty schedules',async()=>{api.rpc.mockResolvedValue({data:null,error:{message:'unavailable'}});render(<ScheduleAdmin workers={[worker]}/>);await screen.findByRole('alert');expect(screen.queryByText('Persona ficticia')).toBeNull()});
});
