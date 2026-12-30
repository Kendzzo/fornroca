import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {OrdersLogin} from '@/orders/AuthScreens';
const {action,setSession,magic,choose}=vi.hoisted(()=>({action:vi.fn(),setSession:vi.fn(),magic:vi.fn(),choose:vi.fn()}));
vi.mock('@/orders/api',()=>({orderAction:action,ordersClient:{auth:{setSession,signInWithOtp:magic}}}));
vi.mock('@/orders/device-storage',()=>({ordersDeviceStorage:{choose,canRemember:true}}));
beforeEach(()=>{action.mockImplementation(async ({action:a}:any)=>a==='shops'?{shops:[{id:'one',slug:'montilivi',name:'MONTILIVI'}]}:{session:{access_token:'test',refresh_token:'test'}});setSession.mockResolvedValue({error:null});magic.mockResolvedValue({error:null})});
afterEach(()=>{cleanup();vi.clearAllMocks()});
describe('Device authorization UI',()=>{
 it('authorizes shop once using the existing PIN and remembers only the authenticated session',async()=>{render(<MemoryRouter><OrdersLogin/></MemoryRouter>);fireEvent.click(await screen.findByRole('button',{name:'MONTILIVI'}));expect(screen.getByText('Autorizar este dispositivo',{exact:true})).toBeDefined();fireEvent.change(screen.getByLabelText('PIN inicial de autorización'),{target:{value:'1234'}});fireEvent.click(screen.getByRole('button',{name:'Autorizar y entrar'}));await waitFor(()=>expect(setSession).toHaveBeenCalled());expect(choose).toHaveBeenCalledWith(true);expect(action).toHaveBeenCalledWith({action:'login',shop_id:'one',pin:'1234'})});
 it('labels Administration and uses an email link without public sign-up or a password field',async()=>{render(<MemoryRouter><OrdersLogin/></MemoryRouter>);fireEvent.click(await screen.findByRole('button',{name:'Administración',exact:true}));expect(screen.queryByLabelText('Contraseña',{exact:true})).toBeNull();fireEvent.change(screen.getByLabelText('Correo electrónico'),{target:{value:'demo@example.invalid'}});fireEvent.click(screen.getByRole('button',{name:'Enviar enlace seguro'}));await waitFor(()=>expect(magic).toHaveBeenCalledWith({email:'demo@example.invalid',options:{shouldCreateUser:false,emailRedirectTo:window.location.origin+'/pedidos/recuperar'}}));expect(choose).toHaveBeenCalledWith(true)});
});
