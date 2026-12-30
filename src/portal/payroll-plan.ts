export type PayrollWorker = {id:string; dni:string; full_name:string; active:boolean};
export type PageMatch = {page:number; candidates:string[]; workerId:string|null; checked:boolean; blocked:boolean};
export type PayrollGroup = {workerId:string; pages:number[]};

const normalize = (s:string)=>s.toUpperCase().replace(/[^A-Z0-9]/g,'');
const ID_PATTERN=/(?<![A-Z0-9])(?:[XYZ][ .-]*\d(?:[ .-]*\d){6}[ .-]*[A-Z]|\d(?:[ .-]*\d){7}[ .-]*[A-Z])(?![A-Z0-9])/gi;
export function matchPayrollPages(texts:string[],workers:PayrollWorker[]):PageMatch[]{
 const lookup=new Map<string,string[]>();
 for(const w of workers){const id=normalize(w.dni);if(!/^(?:\d{8}|[XYZ]\d{7})[A-Z]$/.test(id))continue;lookup.set(id,[...(lookup.get(id)||[]),w.id]);}
 return texts.map((text,i)=>{
  const candidates=[...new Set([...text.matchAll(ID_PATTERN)].flatMap(m=>lookup.get(normalize(m[0]))??[]))];
  return {page:i+1,candidates,workerId:candidates.length===1?candidates[0]:null,checked:false,blocked:candidates.length>1};
 });
}
export function makePayrollPlan(pages:PageMatch[],workers:PayrollWorker[],pageCount:number):PayrollGroup[]{
 if(pageCount<1||pages.length!==pageCount||new Set(pages.map(p=>p.page)).size!==pageCount||pages.some(p=>p.page<1||p.page>pageCount||!Number.isInteger(p.page)))throw new Error('El lote no contiene todas las páginas.');
 const allowed=new Set(workers.map(w=>w.id));const groups=new Map<string,number[]>();
 for(const p of pages){
   if(p.blocked)throw new Error('Hay páginas con varios trabajadores identificados. Es necesario un PDF separado del gestor.');
   if(!p.workerId||!allowed.has(p.workerId)||!p.checked)throw new Error('Revisa y asigna todas las páginas antes de publicar.');
   if(p.candidates.length===1&&p.candidates[0]!==p.workerId)throw new Error('La asignación contradice el identificador localizado; solicita una copia corregida.');
   groups.set(p.workerId,[...(groups.get(p.workerId)??[]),p.page]);
 }
 return [...groups].map(([workerId,pages])=>({workerId,pages:pages.sort((a,b)=>a-b)}));
}
export function monthLabel(period:string){
 const [y,m]=period.split('-').map(Number);
 return new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,1)));
}
