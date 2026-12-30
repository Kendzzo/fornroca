import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import {ORDERS_SESSION_KEY,ordersDeviceStorage} from './device-storage';
// Separate storage prevents the shop session from replacing the worker's session.
export const ordersClient=createClient<Database>(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{storageKey:ORDERS_SESSION_KEY,storage:ordersDeviceStorage.storage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
export class OrderError extends Error{constructor(message:string,public code:string){super(message);}}
export async function orderAction<T=Record<string,unknown>>(body:Record<string,unknown>):Promise<T>{
 const {data,error}=await ordersClient.functions.invoke('order-api',{body});
 if(error){if(error.context instanceof Response){const info=await error.context.json().catch(()=>null);if(info?.error)throw new OrderError(info.error,info.code||'REQUEST_FAILED');}throw new OrderError('No se ha podido conectar. Tus cambios siguen pendientes.','NETWORK');}
 if(data?.error)throw new OrderError(data.error,data.code||'REQUEST_FAILED');return data as T;
}