export type Range={start:string;end:string};
export type VacationStatus='pending'|'approved'|'rejected'|'cancelled';
export type VacationRequest=Range&{status:VacationStatus;version:number;note:string|null};
export type VacationCalendar={year:number;today:string;active:boolean;canManageVacations?:boolean;editable:boolean;mine:VacationRequest|null;company:Range[];occupied:Range[];blocked:Range[]};
export type VacationAdminWorker={id:string;name:string;establishment:string|null;active:boolean;request:VacationRequest|null;company:Range[]};
export type VacationAdminCalendar={year:number;today:string;active:boolean;workers:VacationAdminWorker[];blocked:Range[]};
const DAY=86400000;
export function isDate(s:string){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;}
export function addDays(s:string,n:number){if(!isDate(s))throw new Error('Fecha incorrecta');return new Date(Date.parse(s+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);}
export function period(start:string,days:number):Range{return {start,end:addDays(start,days-1)};}
export function overlaps(a:Range,b:Range){return a.start<=b.end&&b.start<=a.end;}
export function inRange(d:string,r:Range){return d>=r.start&&d<=r.end;}
export function countDays(r:Range){return Math.round((Date.parse(r.end+'T00:00:00Z')-Date.parse(r.start+'T00:00:00Z'))/DAY)+1;}
export function distinctDays(ranges:Range[]){const result=new Set<string>();for(const r of ranges)for(let date=r.start;date<=r.end;date=addDays(date,1))result.add(date);return result.size;}
export function todayMadrid(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export function cutoff(year:number){return addDays(year+'-03-01',-1);}
export function canWorkerEdit(today:string,year:number){return isDate(today)&&today>=year+'-01-01'&&today<=cutoff(year);}
export function validateStart(start:string,cal:VacationCalendar,ignorePast=false):string|null{
 if(!isDate(start))return 'Elige una fecha válida.';
 const r=period(start,15);
 if(!start.startsWith(cal.year+'-')||!r.end.startsWith(cal.year+'-'))return 'Los 15 días tienen que terminar dentro del mismo año.';
 if(!ignorePast&&start<cal.today)return 'Esa fecha ya ha pasado.';
 if(cal.company.some(x=>overlaps(r,x)))return 'Coincide con tus días asignados por la empresa.';
 if(cal.blocked.some(x=>overlaps(r,x)))return 'Hay días bloqueados por la empresa.';
 if(cal.occupied.some(x=>overlaps(r,x)))return 'Hay días reservados por otro trabajador.';
 return null;
}
export function availableStarts(cal:VacationCalendar,month:number){const first=cal.year+'-'+String(month+1).padStart(2,'0')+'-01';const next=month===11?(cal.year+1)+'-01-01':cal.year+'-'+String(month+2).padStart(2,'0')+'-01';const result:string[]=[];for(let s=first;s<next;s=addDays(s,1))if(!validateStart(s,cal))result.push(s);return result;}
export function fmt(s:string){return new Intl.DateTimeFormat('es-ES',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(s+'T00:00:00Z'));}
export function monthName(month:number){return new Intl.DateTimeFormat('es-ES',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2027,month,1)));}
export function calendarCells(year:number,month:number){const start=year+'-'+String(month+1).padStart(2,'0')+'-01';const first=new Date(start+'T00:00:00Z').getUTCDay();const lead=(first+6)%7;const days=month===11?31:new Date(Date.UTC(year,month+1,0)).getUTCDate();return [...Array(lead).fill(null),...Array.from({length:days},(_,i)=>addDays(start,i))] as (string|null)[];}
export function statusLabel(status:VacationStatus){return ({pending:'Pendiente de aprobación',approved:'Vacaciones aprobadas',rejected:'Solicitud rechazada',cancelled:'Solicitud cancelada'})[status];}

export function mergeRanges(ranges:Range[]):Range[]{const result:Range[]=[];for(const r of [...ranges].sort((a,b)=>a.start.localeCompare(b.start))){const last=result[result.length-1];if(last&&r.start<=addDays(last.end,1)){if(r.end>last.end)last.end=r.end;}else result.push({...r});}return result;}
