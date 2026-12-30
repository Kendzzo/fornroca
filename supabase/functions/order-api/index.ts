import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.25.76';
import { buildDrinksMessage } from '../_shared/order-message.ts';
import { sharedAccount,matchesSharedAccount } from '../_shared/order-comandas-access.ts';
const uuid=z.string().uuid();
const provider=z.enum(['market','drinks']);
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('shops')}),
 z.object({action:z.literal('login'),shop_id:uuid,pin:z.string().regex(/^\d{4}$/)}),
 z.object({action:z.literal('login_comandas'),shop_id:uuid,password:z.string().min(1).max(72)}),
 z.object({action:z.literal('sync')}),
 z.object({action:z.literal('quantity'),operation_id:uuid,shop_id:uuid,product_id:uuid,delta:z.number().int().min(-1).max(1).optional(),value:z.number().int().min(0).max(99999).optional(),revision:z.number().int().min(0).optional()}),
 z.object({action:z.literal('history'),provider:provider.optional(),shop_id:uuid.optional(),product_id:uuid.optional(),from:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),to:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),offset:z.number().int().min(0).default(0)}),
 z.object({action:z.literal('start_market')}),
 z.object({action:z.literal('mark'),purchase_id:uuid,product_id:uuid,mark:z.enum(['bought','out','undo']),operation_id:uuid}),
 z.object({action:z.literal('finish_market'),purchase_id:uuid}),
 z.object({action:z.literal('prepare_drinks'),shop_id:uuid}),
 z.object({action:z.literal('finish_drinks'),purchase_id:uuid}),
 z.object({action:z.literal('logout')}),
 z.object({action:z.literal('revoke'),shop_id:uuid}),
 z.object({action:z.literal('settings'),drinks_phone:z.string().regex(/^\+?[\d ]{0,20}$/)}),
 z.object({action:z.literal('shop'),id:uuid.optional(),name:z.string().trim().min(1).max(100),position:z.number().int().min(0).max(999),active:z.boolean(),pin:z.string().regex(/^\d{4}$/).optional()}),
 z.object({action:z.literal('category'),id:uuid.optional(),provider,name:z.string().trim().min(1).max(100),position:z.number().int().min(0).max(999),active:z.boolean()}),
 z.object({action:z.literal('product'),id:uuid.optional(),provider,category_id:uuid,name:z.string().trim().min(1).max(240),format:z.string().max(100),promotion:z.string().max(100),notes:z.string().max(500),position:z.number().int().min(0).max(999),active:z.boolean(),archived:z.boolean()}),
 z.object({action:z.literal('delete_product'),id:uuid}),
 z.object({action:z.literal('invite_master'),email:z.string().email(),redirect:z.string().url()}),
]);
const shopFields='id,slug,name,position,active,last_market_at,last_drinks_at';
const messages:Record<string,string>={FORBIDDEN:'No tienes permiso para esta acción.',SESSION_REVOKED:'Este acceso ha caducado o ha sido revocado. Vuelve a entrar.',QUANTITY_CONFLICT:'La cantidad ha cambiado en otro dispositivo. Revisa el valor actual.',ALREADY_PURCHASED:'Estas unidades ya están compradas. Solo puedes cambiar las pendientes.',ITEM_INACTIVE:'Este producto o esta tienda ya no está disponible.',UNRESOLVED_PRODUCTS:'Hay productos pendientes sin marcar. Revísalos antes de finalizar.',ORDER_CHANGED:'El pedido ha cambiado desde que preparaste el mensaje. Revisa y vuelve a copiarlo.',PURCHASE_CLOSED:'Esta compra ya está cerrada.',EMPTY_ORDER:'No hay productos solicitados.',PENDING_QUANTITIES:'Hay cantidades pendientes. Resuélvelas antes de desactivar.',HAS_HISTORY:'Esta referencia tiene pedidos o histórico. Archívala en lugar de eliminarla.',MFA_REQUIRED:'Confirma el código de seguridad de tu aplicación autenticadora.'};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
async function hash(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('');}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST')return reply({error:'Método no permitido.'},405);
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),secret=Deno.env.get('ORDER_LOGIN_SECRET');
 if(!url||!key||!secret)return reply({error:'Servicio no disponible.'},503);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  const parsed=schema.safeParse(await req.json());if(!parsed.success)return reply({error:'Datos incompletos o no válidos.'},400);const body=parsed.data;
  const rpc=async(name:string,args:Record<string,unknown>)=>{const {data,error}=await db.rpc(name,args);if(error)throw error;return data;};
  if(body.action==='shops'){const {data,error}=await db.from('order_shops').select(shopFields).eq('active',true).order('position');if(error)throw error;const readiness=await db.rpc('order_shared_login_ready');const ready=!readiness.error&&readiness.data===true;return reply({shops:(data||[]).map(s=>({...s,shared_login:ready&&!!sharedAccount(s.slug)}))});}
  if(body.action==='login_comandas'){
   const readiness=await db.rpc('order_shared_login_ready');if(readiness.error||readiness.data!==true)return reply({error:'El acceso compartido aún no está disponible. Usa el PIN anterior de Pedidos.'},503);
   const {data:shop,error:shopError}=await db.from('order_shops').select('id,slug,active').eq('id',body.shop_id).maybeSingle();
   const account=shop?.active?sharedAccount(shop.slug):null;
   if(shopError||!account)return reply({error:'No se pudo acceder. Comprueba la tienda y contraseña.'},401);
   const publicKey=Deno.env.get('SUPABASE_ANON_KEY');if(!publicKey)return reply({error:'Servicio no disponible.'},503);
   const loginClient=createClient(url,publicKey,{auth:{persistSession:false,autoRefreshToken:false}});
   const {data,error}=await loginClient.auth.signInWithPassword({email:account.email,password:body.password});
   if(error||!data.session||!data.user)return reply({error:'No se pudo acceder. Comprueba la tienda y contraseña.'},401);
   const {data:access,error:accessError}=await db.from('comandas_access').select('role,store').eq('user_id',data.user.id).maybeSingle();
   if(accessError||!matchesSharedAccount(shop.slug,data.user,access))return reply({error:'No tienes acceso a esta tienda.'},403);
   const {data:claims,error:claimsError}=await loginClient.auth.getClaims(data.session.access_token);
   if(claimsError||!claims?.claims.session_id)throw new Error('LOGIN_FAILED');
   await rpc('order_register_comandas_device',{p_user:data.user.id,p_shop:shop.id,p_session:claims.claims.session_id});
   return reply({session:data.session});
  }
  if(body.action==='login'){
   const fingerprint=await hash(secret+':'+(req.headers.get('x-forwarded-for')?.split(',')[0]||req.headers.get('cf-connecting-ip')||'unknown'));
   if(!await rpc('order_check_pin',{p_shop:body.shop_id,p_pin:body.pin,p_fingerprint:fingerprint}))return reply({error:'No se pudo acceder. Comprueba el PIN o espera 15 minutos si has realizado varios intentos.'},401);
   const {data:shop}=await db.from('order_shops').select('*').eq('id',body.shop_id).single();if(!shop?.active)throw new Error('FORBIDDEN');
   const hmacKey=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
   const password=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',hmacKey,new TextEncoder().encode(shop.id))),v=>v.toString(16).padStart(2,'0')).join('')+'aA1!';
   const email=`orders-${shop.id}@devices.fornroca.invalid`;
   let userId=shop.auth_user_id;
   if(!userId){
    const {data,error}=await db.auth.admin.createUser({email,password,email_confirm:true});
    if(error||!data.user)throw new Error('ACCESS_SETUP_FAILED');userId=data.user.id;
    const {error:saveError}=await db.from('order_shops').update({auth_user_id:userId}).eq('id',shop.id).is('auth_user_id',null);if(saveError)throw saveError;
    const {error:roleError}=await db.from('order_roles').insert({user_id:userId,role:'shop',shop_id:shop.id});if(roleError)throw roleError;
   }
   const loginClient=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
   const {data,error}=await loginClient.auth.signInWithPassword({email,password});if(error||!data.session)throw new Error('LOGIN_FAILED');
   const {data:claims,error:claimsError}=await loginClient.auth.getClaims(data.session.access_token);if(claimsError||!claims?.claims.session_id)throw new Error('LOGIN_FAILED');
   const {error:deviceError}=await db.from('order_devices').insert({session_id:claims.claims.session_id,user_id:userId,shop_id:shop.id,pin_version:shop.pin_version});if(deviceError)throw deviceError;
   return reply({session:data.session});
  }
  const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];if(!token)return reply({error:'Entra para continuar.'},401);
  const {data:auth,error:authError}=await db.auth.getUser(token);if(authError||!auth.user)return reply({error:'Tu sesión ha caducado. Vuelve a entrar.'},401);
  const user=auth.user;
  const {data:claims,error:claimsError}=await db.auth.getClaims(token);if(claimsError||!claims?.claims)throw new Error('SESSION_REVOKED');
  if(body.action==='invite_master'){
   const [{data:owner},{data:ownerRole}]=await Promise.all([db.from('workers').select('id').eq('user_id',user.id).eq('active',true).eq('is_master',true).maybeSingle(),db.from('user_roles').select('id').eq('user_id',user.id).eq('role','admin').maybeSingle()]);
   if(!owner||!ownerRole)throw new Error('FORBIDDEN');
   const redirect=new URL(body.redirect);if(!['https://fornroca.lovable.app','https://www.fornroca.com','https://fornroca.com'].includes(redirect.origin)||redirect.pathname!=='/pedidos/recuperar')throw new Error('FORBIDDEN');
   const {data,error}=await db.auth.admin.inviteUserByEmail(body.email,{redirectTo:body.redirect});if(error||!data.user)throw new Error('INVITE_FAILED');
   const {error:roleError}=await db.from('order_roles').insert({user_id:data.user.id,role:'master'});if(roleError)throw roleError;return reply({ok:true});
  }
  const {data:role}=await db.from('order_roles').select('*').eq('user_id',user.id).maybeSingle();if(!role)throw new Error('FORBIDDEN');const master=role.role==='master';
  if(master&&user.factors?.some(f=>f.status==='verified')&&claims.claims.aal!=='aal2')throw new Error('MFA_REQUIRED');
  if(!master){
   const [{data:device},{data:shop}]=await Promise.all([db.from('order_devices').select('*').eq('session_id',claims.claims.session_id).eq('user_id',user.id).eq('shop_id',role.shop_id).maybeSingle(),db.from('order_shops').select('active,pin_version').eq('id',role.shop_id).single()]);
   if(role.auth_source==='comandas'&&!await rpc('order_shared_store_matches',{p_user:user.id,p_shop:role.shop_id}))throw new Error('SESSION_REVOKED');
   if(!device||!shop?.active||device.revoked_at||new Date(device.expires_at).getTime()<=Date.now()||device.pin_version!==shop.pin_version)throw new Error('SESSION_REVOKED');
  }
  if(body.action==='logout'){await db.from('order_devices').update({revoked_at:new Date().toISOString()}).eq('session_id',claims.claims.session_id).eq('user_id',user.id);return reply({ok:true});}
  if(body.action==='sync'){
   let shopsQuery=db.from('order_shops').select(shopFields).order('position');let linesQuery=db.from('order_lines').select('*');
   if(!master){shopsQuery=shopsQuery.eq('id',role.shop_id);linesQuery=linesQuery.eq('shop_id',role.shop_id);}
   const queries=await Promise.all([shopsQuery,db.from('order_products').select('*').order('position'),db.from('order_categories').select('*').order('position'),linesQuery,master?db.from('order_purchases').select('*').eq('provider','market').eq('status','open').maybeSingle():Promise.resolve({data:null,error:null}),master?db.from('order_settings').select('*').single():Promise.resolve({data:null,error:null})]);
   for(const q of queries)if(q.error)throw q.error;
   return reply({role:role.role,shop_id:role.shop_id,shops:queries[0].data,products:queries[1].data,categories:queries[2].data,lines:queries[3].data,purchase:queries[4].data,settings:queries[5].data});
  }
  if(body.action==='quantity'){
   if(!master&&body.shop_id!==role.shop_id)throw new Error('FORBIDDEN');
   if((body.delta===undefined)===(body.value===undefined))throw new Error('INVALID_QUANTITY');
   return reply({line:await rpc('order_change_quantity',{p_operation:body.operation_id,p_user:user.id,p_shop:body.shop_id,p_product:body.product_id,p_delta:body.delta??null,p_value:body.value??null,p_revision:body.revision??null})});
  }
  if(body.action==='history'){
   let query=db.from('order_purchases').select('id,provider,started_at,finished_at,observations,order_history_lines!inner(*)').eq('status','closed').order('finished_at',{ascending:false}).range(body.offset,body.offset+49);
   if(!master||body.shop_id)query=query.eq('order_history_lines.shop_id',master?body.shop_id:role.shop_id);
   if(body.provider)query=query.eq('provider',body.provider);if(body.product_id)query=query.eq('order_history_lines.product_id',body.product_id);
   if(body.from)query=query.gte('finished_at',`${body.from}T00:00:00+01:00`);if(body.to)query=query.lte('finished_at',`${body.to}T23:59:59+01:00`);
   const {data,error}=await query;if(error)throw error;return reply({history:data});
  }
  if(!master)throw new Error('FORBIDDEN');
  if(body.action==='start_market')return reply({purchase_id:await rpc('order_start_market',{p_user:user.id})});
  if(body.action==='mark'){await rpc('order_mark_market',{p_purchase:body.purchase_id,p_product:body.product_id,p_mark:body.mark,p_user:user.id,p_operation:body.operation_id});return reply({ok:true});}
  if(body.action==='finish_market')return reply({purchase_id:await rpc('order_finish_market',{p_purchase:body.purchase_id,p_user:user.id})});
  if(body.action==='prepare_drinks'){
   const id=await rpc('order_prepare_drinks',{p_shop:body.shop_id,p_user:user.id});
   const results=await Promise.all([db.from('order_purchases').select('prepared_snapshot').eq('id',id).single(),db.from('order_shops').select('name').eq('id',body.shop_id).single(),db.from('order_products').select('id,name,format,category_id').eq('provider','drinks').order('position'),db.from('order_categories').select('id,name').eq('provider','drinks').order('position')]);
   for(const r of results)if(r.error)throw r.error;
   const snapshot=results[0].data?.prepared_snapshot as {product_id:string;quantity:number;revision:number}[];
   const lines=snapshot.map(l=>({...l,shop_id:body.shop_id,purchased:0,out_of_stock:false,updated_at:''}));
   return reply({purchase_id:id,lines,message:buildDrinksMessage(results[1].data?.name||'',results[2].data||[],results[3].data||[],snapshot)});
  }
  if(body.action==='finish_drinks')return reply({purchase_id:await rpc('order_finish_drinks',{p_purchase:body.purchase_id,p_user:user.id})});
  if(body.action==='revoke'){const {error}=await db.from('order_devices').update({revoked_at:new Date().toISOString()}).eq('shop_id',body.shop_id).is('revoked_at',null);if(error)throw error;await db.from('order_operations').insert({id:crypto.randomUUID(),user_id:user.id,action:'sessions_revoked',result:{shop_id:body.shop_id}});return reply({ok:true});}
  if(body.action==='settings'){const {error}=await db.from('order_settings').update({drinks_phone:body.drinks_phone}).eq('id','orders');if(error)throw error;return reply({ok:true});}
  if(['shop','category','product'].includes(body.action)){
   if(body.action==='shop'&&!body.id&&!body.pin)return reply({error:'Indica un PIN de cuatro dígitos para la nueva tienda.'},400);
   const {action,id,...fields}=body as Extract<typeof body,{action:'shop'|'category'|'product'}>;const values:Record<string,unknown>={...fields};delete values.pin;
   if(id&&values.active===false){
    let pending=db.from('order_lines').select('shop_id',{count:'exact',head:true}).gt('quantity',0);
    if(action==='shop')pending=pending.eq('shop_id',id);else if(action==='product')pending=pending.eq('product_id',id);else{const {data:ps}=await db.from('order_products').select('id').eq('category_id',id);pending=pending.in('product_id',(ps||[]).map(p=>p.id));}
    const {count,error}=await pending;if(error)throw error;if(count)throw new Error('PENDING_QUANTITIES');
   }
   if(action==='product'){const {data:c}=await db.from('order_categories').select('provider').eq('id',values.category_id).single();if(c?.provider!==values.provider)throw new Error('WRONG_PROVIDER');}
   if(action==='shop'&&!id)values.slug=crypto.randomUUID();
   const table=action==='shop'?'order_shops':action==='category'?'order_categories':'order_products';
   const query=id?db.from(table).update(values).eq('id',id):db.from(table).insert(values);const {data,error}=await query.select('id').single();if(error||!data)throw error||new Error('SAVE_FAILED');
   if(action==='shop'&&'pin' in body&&body.pin)await rpc('order_set_shop_pin',{p_shop:data.id,p_pin:body.pin,p_user:user.id});
   if(action==='shop'&&values.active===false)await db.from('order_devices').update({revoked_at:new Date().toISOString()}).eq('shop_id',data.id).is('revoked_at',null);
   const {error:auditError}=await db.from('order_operations').insert({id:crypto.randomUUID(),user_id:user.id,action:`${action}_updated`,result:{id:data.id,...values}});if(auditError)throw auditError;
   return reply({ok:true,id:data.id});
  }
  if(body.action==='delete_product'){
   const [{count:history},{count:lines}]=await Promise.all([db.from('order_history_lines').select('id',{count:'exact',head:true}).eq('product_id',body.id),db.from('order_lines').select('shop_id',{count:'exact',head:true}).eq('product_id',body.id)]);
   if(history||lines)throw new Error('HAS_HISTORY');const {error}=await db.from('order_products').delete().eq('id',body.id);if(error)throw error;await db.from('order_operations').insert({id:crypto.randomUUID(),user_id:user.id,action:'product_deleted',result:{id:body.id}});return reply({ok:true});
  }
  throw new Error('FORBIDDEN');
 }catch(e){const raw=e instanceof Error?e.message:String((e as {message?:string})?.message||'');const code=Object.keys(messages).find(k=>raw.includes(k));return reply({error:code?messages[code]:'No se pudo completar la operación. Vuelve a intentarlo.',code:code||'OPERATION_FAILED'},code==='FORBIDDEN'?403:code==='SESSION_REVOKED'?401:400);}
});