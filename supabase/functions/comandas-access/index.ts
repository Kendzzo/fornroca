import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleAdminRequest } from './handler.js';

const origins = new Set(['https://www.fornroca.com','https://fornroca.com']);
const url = Deno.env.get('SUPABASE_URL')!;
const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
// Credential is provided only inside the managed Edge runtime. Never return or log it.
const createPrivilegedClient = () => createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const safeAuthOptions={persistSession:false,autoRefreshToken:false};
Deno.serve(async (req:Request) => {
  const origin=req.headers.get('origin')??'';
  const headers:Record<string,string>={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
  if(origin&&origins.has(origin)){
    headers['Access-Control-Allow-Origin']=origin;
    headers['Access-Control-Allow-Headers']='authorization, apikey, content-type, x-client-info';
    headers['Access-Control-Allow-Methods']='POST, OPTIONS';
  }
  const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
  if(origin&&!origins.has(origin))return reply(403,{error:'Origen no autorizado'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply(405,{error:'Método no permitido'});
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return reply(401,{error:'Sesión requerida'});
  try {
    const raw=await req.text();
    if(raw.length>4096)return reply(413,{error:'Solicitud demasiado grande'});
    let body;
    try{body=JSON.parse(raw);}catch{return reply(400,{error:'Solicitud no válida'});}
    // The privileged client is created lazily, after the verified caller's role is checked.
    let privileged:ReturnType<typeof createPrivilegedClient>|undefined;
    const db=()=>privileged??=createPrivilegedClient();
    const output=await handleAdminRequest(token,body,{
      authenticate:async (jwt:string)=>{
        const publicClient=createClient(url,anon,{auth:safeAuthOptions,global:{headers:{Authorization:'Bearer '+jwt}}});
        const {data,error}=await publicClient.auth.getUser(jwt);
        if(error||!data.user)return null;
        const row=await publicClient.from('comandas_access').select('role,store').eq('user_id',data.user.id).maybeSingle();
        if(row.error||!row.data)return null;
        return {email:data.user.email,...row.data};
      },
      listAccess:async ()=>{
        const {data,error}=await db().from('comandas_access').select('user_id,role,store').neq('role','admin');
        if(error)throw new Error('access list failed');
        return data;
      },
      getUser:async (id:string)=>{
        const {data,error}=await db().auth.admin.getUserById(id);
        if(error)throw new Error('account retrieval failed');
        return data.user;
      },
      createUser:async (email:string,password:string)=>{
        const {data,error}=await db().auth.admin.createUser({email,password,email_confirm:true,app_metadata:{comandas_managed:true}});
        if(error)throw new Error('account creation failed');
        return data.user;
      },
      updatePassword:async (id:string,password:string)=>{
        const {error}=await db().auth.admin.updateUserById(id,{password});
        if(error)throw new Error('password update failed');
      },
      insertAccess:async (row:{user_id:string,role:string,store:string|null})=>{
        const {error}=await db().from('comandas_access').insert(row);
        if(error)throw new Error('access assignment failed');
      }
    });
    return reply(output.status,output.body);
  }catch{
    // Do not log request payloads, tokens, credentials or provider error objects.
    return reply(409,{error:'No se pudo completar la operación. Verifica la cuenta y contacta con soporte si persiste.'});
  }
});
