import { useEffect,useState } from 'react';
import { Link,useNavigate } from 'react-router-dom';
import { ArrowLeft,LockKeyhole,ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ordersClient,orderAction } from './api';
import type { Shop } from './model';
import logo from '@/assets/logo-fornroca.png';
import './orders.css';
import { canUseSharedStoreLogin } from './shared-access';
export function OrdersLogin({needsMfa=false}:{needsMfa?:boolean}){
 type LoginShop=Shop&{shared_login?:boolean};
 const [legacyPin,setLegacyPin]=useState(false);
 const [shops,setShops]=useState<LoginShop[]>([]),[shop,setShop]=useState<LoginShop|null>(null),[master,setMaster]=useState(false),[recovery,setRecovery]=useState(false),[pin,setPin]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[code,setCode]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 useEffect(()=>{void orderAction<{shops:LoginShop[]}>({action:'shops'}).then(r=>setShops(r.shops)).catch(e=>setError(e.message));},[]);
 const login=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError('');try{
  if(needsMfa){const {data,error}=await ordersClient.auth.mfa.listFactors();if(error)throw error;const factor=data.totp[0];if(!factor)throw new Error('No hay un autenticador disponible.');const result=await ordersClient.auth.mfa.challengeAndVerify({factorId:factor.id,code});if(result.error)throw result.error;window.location.assign('/pedidos');}
  else if(master&&recovery){const {error}=await ordersClient.auth.resetPasswordForEmail(email,{redirectTo:`${window.location.origin}/pedidos/recuperar`});if(error)throw error;setNotice('Si el correo tiene acceso, recibirás un enlace para cambiar la contraseña.');}
  else if(master){const {error}=await ordersClient.auth.signInWithPassword({email,password});if(error)throw error;}
  else if(shop&&canUseSharedStoreLogin(shop)&&!legacyPin){const {session}=await orderAction<{session:{access_token:string;refresh_token:string}}>({action:'login_comandas',shop_id:shop.id,password:pin});const {error}=await ordersClient.auth.setSession(session);if(error)throw error;setPin('');}
  else if(shop){const {session}=await orderAction<{session:{access_token:string;refresh_token:string}}>({action:'login',shop_id:shop.id,pin});const {error}=await ordersClient.auth.setSession(session);if(error)throw error;setPin('');}
 }catch(e){setError(e instanceof Error?e.message:'No se pudo acceder.');}finally{setBusy(false);}};
 const shared=canUseSharedStoreLogin(shop)&&!legacyPin;
 const reset=()=>{setShop(null);setLegacyPin(false);setMaster(false);setRecovery(false);setPin('');setError('');setNotice('');};
 return <main className="orders-login mx-auto max-w-2xl px-4 py-8 sm:py-14">
  <Link to="/" className="inline-flex items-center gap-2 text-base"><ArrowLeft size={20}/>Web Forn Roca</Link>
  <img src={logo} alt="Forn Roca" className="mt-10 h-16 max-w-full w-auto"/>
  <p className="mt-8 text-muted-foreground text-lg">Espacio de las tiendas</p><h1 className="mt-2">Pedidos</h1>
  {!shop&&!master&&!needsMfa?<><h2 className="mt-10 mb-5">¿En qué tienda trabajas?</h2><div className="grid gap-3 sm:grid-cols-2">{shops.map(s=><Button key={s.id} variant="outline" className="orders-shop-login min-h-24 justify-between px-6 text-xl" onClick={()=>setShop(s)}>{s.name}<ArrowLeft className="rotate-180"/></Button>)}</div>{!shops.length&&!error&&<p role="status">Cargando tiendas…</p>}<Button variant="ghost" className="mt-7" onClick={()=>setMaster(true)}><LockKeyhole/>Acceso de la encargada</Button></>:
  <><Button variant="ghost" className="mt-8 -ml-3" onClick={needsMfa?()=>void ordersClient.auth.signOut({scope:'local'}):reset}><ArrowLeft/>Volver</Button><h2 className="mt-5 mb-6">{needsMfa?'Verificación de seguridad':shop?shop.name:recovery?'Recuperar contraseña':'Acceso de la encargada'}</h2>
   <form onSubmit={login} className="grid gap-5 max-w-md">
    {needsMfa?<label className="grid gap-2">Código de tu autenticador<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))}/></label>:shop?<label className="grid gap-2">{shared?'Contraseña de Comandas':'PIN de la tienda'}<input type="password" inputMode={shared?'text':'numeric'} autoComplete="current-password" pattern={shared?undefined:"[0-9]{4}"} minLength={shared?1:4} maxLength={shared?72:4} required value={pin} onChange={e=>setPin(shared?e.target.value:e.target.value.replace(/\D/g,'').slice(0,4))} className="text-center"/>{shared&&<small>Usa la misma contraseña que para las comandas del obrador.</small>}</label>:<><label className="grid gap-2">Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>{!recovery&&<label className="grid gap-2">Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>}</>}
    <Button disabled={busy} type="submit"><LockKeyhole/>{busy?'Comprobando…':recovery?'Enviar enlace':'Entrar'}</Button>
    {shop&&canUseSharedStoreLogin(shop)&&<Button variant="link" type="button" onClick={()=>{setLegacyPin(v=>!v);setPin('');setError('');}}>{legacyPin?'Usar contraseña de Comandas':'Usar PIN anterior de Pedidos'}</Button>}{master&&!recovery&&<Button variant="link" onClick={()=>setRecovery(true)} type="button">He olvidado mi contraseña</Button>}
   </form></>}
  {error&&<p role="alert" className="mt-5 text-destructive">{error}</p>}{notice&&<p role="status" className="mt-5">{notice}</p>}
 </main>;
}
export function OrdersRecovery(){
 const [ready,setReady]=useState(false),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);const navigate=useNavigate();
 useEffect(()=>{const hash=new URLSearchParams(window.location.hash.slice(1));const recovery=hash.get('type');const {data}=ordersClient.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'||event==='SIGNED_IN'&&recovery==='invite')setReady(true);});void ordersClient.auth.getSession().then(({data})=>{if(data.session&&(recovery==='recovery'||recovery==='invite'))setReady(true);});return()=>data.subscription.unsubscribe();},[]);
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);const {error}=await ordersClient.auth.updateUser({password});if(error)setError(error.message);else{window.history.replaceState({},'',window.location.pathname);navigate('/pedidos',{replace:true});}setBusy(false);};
 return <div className="orders-app"><main className="mx-auto max-w-xl p-6"><img src={logo} alt="Forn Roca" className="h-14 w-auto mb-10"/><h1>Crear una contraseña segura</h1>{ready?<form onSubmit={submit} className="grid gap-5 mt-8"><label className="grid gap-2">Nueva contraseña<input type="password" autoComplete="new-password" minLength={12} required value={password} onChange={e=>setPassword(e.target.value)}/></label><Button type="submit" disabled={busy}><ShieldCheck/>{busy?'Guardando…':'Guardar contraseña'}</Button></form>:<p className="mt-6">Abre el enlace de invitación o recuperación recibido por correo.</p>}{error&&<p role="alert" className="text-destructive mt-4">{error}</p>}<Button asChild variant="outline" className="mt-8"><Link to="/pedidos"><ArrowLeft/>Volver a Pedidos</Link></Button></main></div>;
}