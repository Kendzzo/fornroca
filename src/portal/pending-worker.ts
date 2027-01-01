import {birthCode,normalizeDni} from './documents';

export const PENDING_BIRTH_CODE = 'PENDING';
export function hasPendingBirth(code:string){ return code===PENDING_BIRTH_CODE; }

export function pendingWorker(name:string,dni:string){
 const normalized=normalizeDni(dni);
 if(!name.trim()||!/^(?:\d{8}|[XYZ]\d{7})[A-Z]$/.test(normalized))return null;
 const n=Number(normalized.slice(0,-1).replace(/^X/,'0').replace(/^Y/,'1').replace(/^Z/,'2'));
 if('TRWAGMYFPDXBNJZSQVHLCKE'[n%23]!==normalized.slice(-1))return null;
 return {full_name:name.trim(),dni:normalized,birth_code:PENDING_BIRTH_CODE,active:false,is_master:false,user_id:null};
}

/** A date must be supplied from an authoritative source, never guessed. */
export function activationBirthCode(d:string,m:string,y:string,now=new Date()):string|null{
 if(!/^\d{1,2}$/.test(d)||!/^\d{1,2}$/.test(m)||!/^\d{4}$/.test(y))return null;
 const day=Number(d),month=Number(m),year=Number(y);
 if(year<1900||year>now.getUTCFullYear())return null;
 const t=new Date(Date.UTC(year,month-1,day));
 if(t.getUTCDate()!==day||t.getUTCMonth()!==month-1||t.getUTCFullYear()!==year||t>now)return null;
 return birthCode(d,m,y);
}
