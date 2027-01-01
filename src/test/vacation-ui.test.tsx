import {afterEach,describe,it,expect,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {VacationsView} from '@/components/portal/VacationsView';
import {VacationsAdmin} from '@/components/portal/VacationsAdmin';
import {period,type VacationCalendar,type VacationAdminCalendar,type VacationRequest} from '@/portal/vacation-plan';
import type {VacationAPI} from '@/portal/vacations-api';
vi.mock('@/integrations/supabase/client',()=>({supabase:{rpc:vi.fn()}}));
afterEach(cleanup);
const today='2027-01-08';
const empty:VacationCalendar={year:2027,today,active:true,editable:true,mine:null,company:[period('2027-09-01',16)],occupied:[period('2027-01-20',15)],blocked:[]};
function fixture(){let mine:VacationRequest|null=null;const api:VacationAPI={calendar:async()=>({...empty,mine}),admin:async()=>({year:2027,today,active:true,workers:[{id:'a',name:'Persona ficticia',active:true,establishment:'Tienda ficticia',request:mine,company:empty.company}],blocked:[]}),command:vi.fn(async c=>{if(c.action==='submit')mine={...period(c.start!,15),status:'pending',version:1,note:null};if(c.action==='approve'&&mine)mine={...mine,status:'approved',version:2};})};return api;}
describe('Vacation worker and administration views',()=>{
 it('only allows real starts, requests pending, then approves explicitly in admin',async()=>{
  const api=fixture();render(<VacationsView api={api} today={today}/>);await screen.findByText('16 de 16 días asignados');fireEvent.click(screen.getByRole('button',{name:'Elegir mis 15 días'}));
  expect(screen.getByRole('button',{name:/viernes, 8 de enero, no disponible/i})).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Mes siguiente'}));const day=screen.getByRole('button',{name:/jueves, 4 de febrero, inicio disponible/i});fireEvent.click(day);
  fireEvent.click(screen.getByRole('button',{name:'Solicitar estas vacaciones'}));fireEvent.click(screen.getByRole('button',{name:'Sí, enviar solicitud'}));await screen.findByText('Pendiente de aprobación');expect(api.command).toHaveBeenCalledWith({action:'submit',year:2027,version:0,start:'2027-02-04'});
  cleanup();render(<VacationsAdmin api={api} today={today}/>);await screen.findByText('Persona ficticia');fireEvent.click(screen.getByRole('button',{name:'Aprobar'}));fireEvent.click(screen.getByRole('button',{name:'Confirmar'}));await screen.findByText('Cambio guardado correctamente.');expect(api.command).toHaveBeenCalledWith({action:'approve',year:2027,worker_id:'a',version:1});
  cleanup();render(<VacationsView api={api} today={today}/>);await screen.findByText('Vacaciones aprobadas');
 });
 it('only shows delegated calendar administration to the authorized worker and allows return to personal requests',async()=>{
  const api=fixture();render(<VacationsView api={api} today={today}/>);await screen.findByText('16 de 16 días asignados');expect(screen.queryByRole('button',{name:'Administrar vacaciones'})).toBeNull();
  cleanup();api.calendar=async()=>({...empty,canManageVacations:true});render(<VacationsView api={api} today={today}/>);await screen.findByRole('button',{name:'Administrar vacaciones'});expect(screen.getByRole('button',{name:'Elegir mis 15 días'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Administrar vacaciones'}));await screen.findByText('Solicitudes y calendario');expect(screen.queryByRole('button',{name:'Elegir mis 15 días'})).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Volver a mis vacaciones'}));await screen.findByRole('button',{name:'Elegir mis 15 días'});
 });
 it('does not pretend old data is empty when module is unavailable',async()=>{const api=fixture();api.calendar=async()=>({...empty,active:false});render(<VacationsView api={api} today={today}/>);await screen.findByText('Calendario anterior todavía en servicio');expect(screen.queryByRole('button',{name:'Elegir mis 15 días'})).toBeNull();});
});
