import {supabase} from '@/integrations/supabase/client';
import type {VacationCalendar,VacationAdminCalendar} from './vacation-plan';
type Action='submit'|'cancel'|'approve'|'reject'|'admin_change'|'assign_company'|'clear_company'|'block'|'unblock';
export type VacationCommand={action:Action;year:number;worker_id?:string;start?:string;end?:string;version?:number;note?:string;};
export interface VacationAPI {calendar(year:number):Promise<VacationCalendar>;admin(year:number):Promise<VacationAdminCalendar>;command(cmd:VacationCommand):Promise<void>;}
async function rpc(name:'vacation_calendar'|'vacation_admin_calendar'|'vacation_command',args:Record<string,unknown>){const {data,error}=await (supabase.rpc as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:any,error:any}>)(name,args);if(error)throw new Error(error.message?.startsWith('VAC:')?error.message.slice(4):'No se pudo completar. Comprueba la conexión o contacta con Administración.');return data;}
export const liveVacationApi:VacationAPI={
 calendar:year=>rpc('vacation_calendar',{p_year:year}),
 admin:year=>rpc('vacation_admin_calendar',{p_year:year}),
 command:async cmd=>{await rpc('vacation_command',{p_command:cmd});},
};
