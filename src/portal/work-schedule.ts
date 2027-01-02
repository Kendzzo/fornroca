export const stores=[['montilivi','Montilivi'],['font_polvora','Font Pólvora'],['cangibert','Cangibert'],['placa_barco','Plaça Barco'],['obrador','Obrador']] as const;
export type Store=typeof stores[number][0];
export const days=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
export type Shift={day:number;store:Store|null;start:number;end:number;next_day:boolean;break:number};
export type ScheduleRecord={worker_id:string;revision:number;effective_from:string;contract_minutes:number|null;contract_basis:string|null;home_store:Store|null;shifts:Shift[];planned_minutes:number;state:'draft'|'confirmed';created_at:string};
export type EditShift={day:number;store:Store|'';start:string;end:string;next_day:boolean;break:string};
export const storeLabel=(s:string|null|undefined)=>stores.find(x=>x[0]===s)?.[1]??'Por asignar';
export const formatMinutes=(n:number|null|undefined)=>n==null?'Por confirmar':Math.floor(n/60)+' h'+(n%60?' '+n%60+' min':'');
export function timeMinutes(s:string){if(!/^\d{2}:\d{2}$/.test(s))return null;const [h,m]=s.split(':').map(Number);return h<=23&&m<=59?h*60+m:null;}
export function timeText(n:number){return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
export function contractMinutes(text:string){if(!text.trim())return null;const n=Number(text.replace(',','.'))*60;if(!Number.isFinite(n)||Math.abs(n-Math.round(n))>.00001||n<1||n>10080)return undefined;return Math.round(n);}
export function normalizeShifts(rows:EditShift[]):{shifts:Shift[];total:number;error:string|null}{
 const shifts:Shift[]=[],ranges:Array<[number,number]>=[];let total=0;
 for(const r of rows){
  const start=timeMinutes(r.start),end=timeMinutes(r.end),pause=Number(r.break||'0');const store=stores.find(s=>s[0]===r.store)?.[0];
  if(!Number.isInteger(r.day)||r.day<1||r.day>7||start===null||end===null||!Number.isInteger(pause)||pause<0)return{shifts:[],total:0,error:'Completa día, hora de entrada, salida y pausa.'};
  const dur=end-start+(r.next_day?1440:0);
  if(dur<=0||dur>=1440||pause>=dur||(r.next_day&&end>=start)||(!r.next_day&&end<=start))return{shifts:[],total:0,error:'Revisa las horas o marca salida al día siguiente.'};
  const a=(r.day-1)*1440+start,b=a+dur;
  if(ranges.some(([x,y])=>[-10080,0,10080].some(k=>a<y+k&&b>x+k)))return {shifts:[],total:0,error:'Hay turnos que se solapan para esta persona.'};
  ranges.push([a,b]);total+=dur-pause;shifts.push({day:r.day,store:store??null,start,end,next_day:r.next_day,break:pause});
 }
 if(total>10080||rows.length>42)return{shifts:[],total:0,error:'Total semanal inválido.'};
 return{shifts,total,error:null};
}
export function fromShift(s:Shift):EditShift{return{...s,store:s.store??'',start:timeText(s.start),end:timeText(s.end),break:String(s.break)}}
