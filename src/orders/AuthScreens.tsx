import { useEffect,useState } from 'react';
import { Link,useNavigate } from 'react-router-dom';
import { ArrowLeft,LockKeyhole,ShieldCheck,Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ordersClient,orderAction } from './api';
import type { Shop } from './model';
import logo from '@/assets/logo-fornroca.png';
import './orders.css';
import { canUseSharedStoreLogin } from './shared-access';
import { ordersDeviceStorage } from './device-storage';
export function OrdersLogin({needsMfa=false}:{needsMfa?:boolean}){
 type LoginShop=Shop&{shared_login?:boolean};
 const [legacyPin,setLegacyPin]=useState(false),[remember,setRemember]=useState(true),[passwordMode,setPasswordMode]=useState(false);
 const [shops,setShops]=useState<LoginShop[]>([]),[shop,setShop]=useState<LoginShop|null>(null),[master,setMaster]=useState(false),[recovery,setRecovery]=useState(false),[pin,setPin]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[code,setCode]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 useEffect(()=>{void orderAction<{shops:LoginShop[]}>({action:'shops'}).then(r=>setShops(r.shops)).catch(e=>setError(e.message));},[]);
 const login=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError('');try{
  if(!needsMfa)ordersDeviceStorage.choose(remember);
  if(needsMfa){const {data,error}=await ordersClient.auth.mfa.listFactors();if(error)throw error;const factor=data.totp[0];if(!factor)throw new Error('No hay un autenticador disponible.');const result=await ordersClient.auth.mfa.challengeAndVerify({factorId:factor.id,code});if(result.error)throw result.error;window.location.assign('/pedidos');}
  else if(master&&recovery){const {error}=await ordersClient.auth.resetPasswordForEmail(email,{redirectTo:`${window.location.origin}/pedidos/recuperar`});if(error)throw error;setNotice('Si el correo tiene acceso, recibirás un enlace para cambiar la contraseña.');}
  else if(master&&!passwordMode){const {error}=await ordersClient.auth.signInWithOtp({email:email.trim(),options:{shouldCreateUser:false,emailRedirectTo:`${window.location.origin}/pedidos/recuperar`}});if(error)throw error;setNotice('Abre el enlace de acceso en el dispositivo que quieras autorizar.');}
  else if(master){const {error}=await ordersClient.auth.signInWithPassword({email,password});if(error)throw error;}
  else if(shop&&canUseSharedStoreLogin(shop)&&!legacyPin){const {session}=await orderAction<{session:{access_token:string;refresh_token:string}}>({action:'login_comandas',shop_id:shop.id,password:pin});const {error}=await ordersClient.auth.setSession(session);if(error)throw error;setPin('');}
  else if(shop){const {session}=await orderAction<{session:{access_token:string;refresh_token:string}}>({action:'login',shop_id:shop.id,pin});const {error}=await ordersClient.auth.setSession(session);if(error)throw error;setPin('');}
 }catch(e){setError(e instanceof Error?e.message:'No se pudo acceder.');}finally{setBusy(false);}};
 const shared=canUseSharedStoreLogin(shop)&&!legacyPin;
 const reset=()=>{setShop(null);setLegacyPin(false);setMaster(false);setRecovery(false);setPasswordMode(false);setRemember(true);setPin('');setError('');setNotice('');};
 return <main className="orders-login mx-auto max-w-2xl px-4 py-8 sm:py-14">
  <Link to="/" className="inline-flex items-center gap-2 text-base"><ArrowLeft size={20}/>Web Forn Roca</Link>
  <img src={logo} alt="Forn Roca" className="mt-10 h-16 max-w-full w-auto"/>
  <p className="mt-8 text-muted-foreground text-lg">Espacio de las tiendas</p><h1 className="mt-2">Pedidos</h1>
  {!shop&&!master&&!needsMfa?<><h2 className="mt-10 mb-5">¿En qué tienda trabajas?</h2><div className="grid gap-3 sm:grid-cols-2">{shops.map(s=><Button key={s.id} variant="outline" className="orders-shop-login min-h-24 justify-between px-6 text-xl" onClick={()=>setShop(s)}>{s.name}<ArrowLeft className="rotate-180"/></Button>)}</div>{!shops.length&&!error&&<p role="status">Cargando tiendas…</p>}<Button variant="ghost" className="mt-7" onClick={()=>setMaster(true)}><LockKeyhole/>Administración</Button></>:
  <><Button variant="ghost" className="mt-8 -ml-3" onClick={needsMfa?()=>void ordersClient.auth.signOut({scope:'local'}):reset}><ArrowLeft/>Volver</Button><h2 className="mt-5 mb-2">{needsMfa?'Verificación de seguridad':shop?shop.name:recovery?'Recuperar contraseña':'Administración'}</h2>{!needsMfa&&!recovery&&<p className="orders-intro mb-5">{shop?'Autoriza este dispositivo una sola vez. Luego entrarás directamente, sin PIN.':'Autoriza tu dispositivo con un enlace seguro. Después entrarás directamente, sin contraseña.'}</p>}
   <form onSubmit={login} className="grid gap-5 max-w-md">
    {needsMfa?<label className="grid gap-2">Código de tu autenticador<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))}/></label>:shop?<label className="grid gap-2">{shared?'Contraseña de Comandas (solo para autorizar)':'PIN inicial de autorización'}<input type="password" inputMode={shared?'text':'numeric'} autoComplete="current-password" pattern={shared?undefined:"[0-9]{4}"} minLength={shared?1:4} maxLength={shared?72:4} required value={pin} onChange={e=>setPin(shared?e.target.value:e.target.value.replace(/\D/g,'').slice(0,4))} className="text-center"/>{shared&&<small>Usa la misma contraseña que para las comandas del obrador.</small>}</label>:<><label className="grid gap-2">Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>{!recovery&&passwordMode&&<label className="grid gap-2">Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>}</>}
    {!needsMfa&&!recovery&&ordersDeviceStorage.canRemember&&<label className="orders-device-choice flex items-start gap-3"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/><span><strong>Autorizar este dispositivo</strong><small className="block text-muted-foreground">Solo si es de uso autorizado por Forn Roca. No se guarda la contraseña.</small></span></label>}
    <Button disabled={busy} type="submit">{master&&!passwordMode&&!recovery?<Mail/>:<LockKeyhole/>}{busy?'Comprobando…':recovery?'Enviar enlace':master&&!passwordMode?'Enviar enlace seguro':remember&&!needsMfa?'Autorizar y entrar':'Entrar'}</Button>
    {shop&&canUseSharedStoreLogin(shop)&&<Button variant="link" type="button" onClick={()=>{setLegacyPin(v=>!v);setPin('');setError('');}}>{legacyPin?'Usar contraseña de Comandas':'Usar PIN anterior de Pedidos'}</Button>}{master&&!recovery&&<><Button variant="link" onClick={()=>{setPasswordMode(v=>!v);setPassword('');setError('');setNotice('');}} type="button">{passwordMode?'Entrar con enlace seguro':'Usar contraseña anterior'}</Button>{passwordMode&&<Button variant="link" onClick={()=>setRecovery(true)} type="button">He olvidado mi contraseña</Button>}{!passwordMode&&<p className="text-sm text-muted-foreground">Si aún no has recibido una invitación, el propietario debe autorizar tu correo desde el portal de trabajadores.</p>}</>}
   </form></>}
  {error&&<p role="alert" className="mt-5 text-destructive">{error}</p>}{notice&&<p role="status" className="mt-5">{notice}</p>}
 </main>;
}
export function OrdersRecovery(){
 const initialType=new URLSearchParams(window.location.hash.slice(1)).get('type');
 const [mode,setMode]=useState<'authorize'|'recovery'>(initialType==='recovery'?'recovery':'authorize');
 const [ready,setReady]=useState(false),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[remember,setRemember]=useState(true);const navigate=useNavigate();
 useEffect(()=>{const {data}=ordersClient.auth.onAuthStateChange((event,session)=>{if(event==='PASSWORD_RECOVERY')setMode('recovery');if(session)setReady(true);});void ordersClient.auth.getSession().then(({data})=>{if(data.session)setReady(true);});return()=>data.subscription.unsubscribe();},[]);
 const enter=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError('');try{
  // The backend verifies the role and any pre-existing MFA requirement. The URL itself grants no permission.
  const access=await orderAction<{role:string}>({action:'sync'});if(access.role!=='master')throw new Error('Esta cuenta no tiene acceso de Administración.');
  if(mode==='recovery'){const {error}=await ordersClient.auth.updateUser({password});if(error)throw error;}
  if(remember&&ordersDeviceStorage.canRemember){if(!ordersDeviceStorage.rememberCurrent())throw new Error('No se pudo recordar el dispositivo. Desmarca la casilla para entrar solo esta vez.');}else ordersDeviceStorage.useCurrentTemporarily();
  window.history.replaceState({},'',window.location.pathname);navigate('/pedidos',{replace:true});
 }catch(e){setError(e instanceof Error?e.message:'No se pudo autorizar el dispositivo.');}finally{setBusy(false)}};
 return <div className="orders-app"><main className="mx-auto max-w-xl p-6"><img src={logo} alt="Forn Roca" className="h-14 w-auto mb-10"/><h1>{mode==='recovery'?'Restablecer contraseña':'Autorizar Administración'}</h1>{ready?<form onSubmit={enter} className="grid gap-5 mt-8"><p>Este enlace verifica tu acceso. Si tienes permiso, puedes recordar este dispositivo y no volver a identificarte.</p>{mode==='recovery'&&<label className="grid gap-2">Nueva contraseña<input type="password" autoComplete="new-password" minLength={12} required value={password} onChange={e=>setPassword(e.target.value)}/></label>}{ordersDeviceStorage.canRemember&&<label className="orders-device-choice flex items-start gap-3"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/><span><strong>Autorizar este dispositivo</strong><small className="block text-muted-foreground">Solo en un dispositivo de confianza.</small></span></label>}<Button type="submit" disabled={busy}><ShieldCheck/>{busy?'Comprobando…':mode==='recovery'?'Guardar y entrar':'Autorizar y entrar'}</Button></form>:<p className="mt-6">Abre el enlace seguro recibido por correo en el dispositivo que quieras autorizar.</p>}{error&&<p role="alert" className="text-destructive mt-4">{error}</p>}<Button asChild variant="outline" className="mt-8"><Link to="/pedidos"><ArrowLeft/>Volver a Pedidos</Link></Button></main></div>;
}