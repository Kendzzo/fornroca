import {ACCOUNTS,managedAccounts,validPassword} from '../_shared/comandas-accounts.js';

const adminAccount=ACCOUNTS.find(a=>a.role==='admin');
const sameRole=(row,account)=>row.role===account.role&&(row.store??null)===account.store;
const isManaged=(user,account)=>user?.email?.toLowerCase()===account.email&&user?.app_metadata?.comandas_managed===true;
const result=(status,body)=>({status,body});

// All dependencies are server-side; never trust a client-supplied user id, role or email.
export async function handleAdminRequest(token,body,deps){
  if(typeof token!=='string'||!token)return result(401,{error:'Sesión requerida'});
  const actor=await deps.authenticate(token);
  if(!actor||actor.email?.toLowerCase()!==adminAccount.email||actor.role!=='admin'||actor.store!==null)return result(403,{error:'Acceso no autorizado'});
  if(!body||typeof body!=='object'||Array.isArray(body))return result(400,{error:'Solicitud no válida'});
  const keys=Object.keys(body);
  if(body.action==='list'&&keys.length===1){
    const rows=await deps.listAccess();
    const accounts=managedAccounts.map(a=>{
      const matches=rows.filter(r=>sameRole(r,a));
      return {id:a.id,status:matches.length===0?'pending':matches.length===1?'configured':'conflict'};
    });
    return result(200,{accounts});
  }
  if(body.action!=='setPassword'||keys.some(k=>!['action','account','password'].includes(k)))return result(400,{error:'Solicitud no válida'});
  const account=managedAccounts.find(a=>a.id===body.account);
  if(!account||!validPassword(body.password))return result(400,{error:'Elige un acceso válido y una contraseña de 12 a 72 caracteres con letras y números.'});
  const rows=(await deps.listAccess()).filter(r=>sameRole(r,account));
  if(rows.length>1)return result(409,{error:'Hay varias asignaciones para este acceso. Contacta con soporte.'});
  if(rows.length===1){
    const user=await deps.getUser(rows[0].user_id);
    if(!isManaged(user,account))return result(409,{error:'La cuenta no pertenece a Comandas. No se ha modificado.'});
    await deps.updatePassword(rows[0].user_id,body.password);
    return result(200,{status:'updated'});
  }
  // No password reset by email lookup: an identifier collision never grants control of an existing account.
  const user=await deps.createUser(account.email,body.password);
  if(!user?.id||!isManaged(user,account))return result(409,{error:'No se pudo verificar la nueva cuenta.'});
  try{await deps.insertAccess({user_id:user.id,role:account.role,store:account.store});}
  catch{return result(409,{error:'La cuenta se creó sin permiso asignado. Contacta con soporte; no se ha concedido acceso.'});}
  return result(200,{status:'created'});
}
