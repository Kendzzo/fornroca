export type PayrollWorker = {id:string; dni:string; full_name:string; active:boolean};
export type PageMatch = {page:number; candidates:string[]; workerId:string|null; checked:boolean; blocked:boolean};
export type PayrollGroup = {workerId:string; pages:number[]};

const normalize = (s:string)=>s.toUpperCase().replace(/[^A-Z0-9]/g,'');
const ID_PATTERN=/(?<![A-Z0-9])(?:[XYZ][ .-]*\d(?:[ .-]*\d){6}[ .-]*[A-Z]|\d(?:[ .-]*\d){7}[ .-]*[A-Z])(?![A-Z0-9])/gi;
/** The gestor's table labels separate issuer NIF from the document holder.
 * Never remove an identifier only because it belongs to an administrator.
 * A recognized but incomplete/contradictory table is blocked, not guessed.
 */
function labelledWorkerId(text:string):{id:string|null;blocked:boolean}|null{
 const starts=[...text.matchAll(/\b(?:TREBALLADOR|TRABAJADOR)\s*\/\s*A\b/gi)];
 if(starts.length===0)return null;
 if(starts.length!==1)return {id:null,blocked:true};
 const start=starts[0].index!;
 const rest=text.slice(start);
 const end=rest.search(/\bN\s*\.\s*AFILIACI[ÓO]/i);
 if(end<0)return {id:null,blocked:true};
 const body=rest.slice(0,end);
 if(!/\bDNI\b/i.test(body)||!/\bCATEGOR[IÍ]A\b/i.test(body)||!/\b(?:ANTIGUITAT|ANTIG[ÜU]EDAD)\b/i.test(body))return {id:null,blocked:true};
 const ids=[...new Set([...body.matchAll(ID_PATTERN)].map(m=>normalize(m[0])))];
 if(ids.length!==1)return {id:null,blocked:true};
 const id=ids[0];
 const prefix=text.slice(0,start);
 // Only a NIF explicitly before the EMPRESA header may be treated as issuer.
 const empresa=prefix.search(/\bEMPRESA\b/i);
 const issuerPrefix=empresa<0?'':prefix.slice(0,empresa);
 const issuerMatches=[...issuerPrefix.matchAll(/\bNIF\s*\.?\s*:?\s*((?:[XYZ][ .-]*\d(?:[ .-]*\d){6}[ .-]*[A-Z]|\d(?:[ .-]*\d){7}[ .-]*[A-Z]))(?![A-Z0-9])/gi)];
 const issuerSet=new Set(issuerMatches.map(m=>normalize(m[1])));
 const foreign=[...text.matchAll(ID_PATTERN)].filter(m=>normalize(m[0])!==id);
 if(foreign.length){
   // No competing identifiers after the employee section, or in a non-NIF location.
   if(issuerMatches.length!==1||issuerSet.size!==1||foreign.some(m=>m.index!>=empresa||normalize(m[0])!==normalize(issuerMatches[0][1])))return {id:null,blocked:true};
 }
 return {id,blocked:false};
}
export function matchPayrollPages(texts:string[],workers:PayrollWorker[]):PageMatch[]{
 const lookup=new Map<string,string[]>();
 for(const w of workers){const id=normalize(w.dni);if(!/^(?:\d{8}|[XYZ]\d{7})[A-Z]$/.test(id))continue;lookup.set(id,[...(lookup.get(id)||[]),w.id]);}
 return texts.map((text,i)=>{
  const labelled=labelledWorkerId(text);
  if(labelled){
   const candidates=labelled.id?lookup.get(labelled.id)??[]:[];
   const blocked=labelled.blocked||candidates.length!==1;
   return {page:i+1,candidates,workerId:blocked?null:candidates[0],checked:false,blocked};
  }
  const candidates=[...new Set([...text.matchAll(ID_PATTERN)].flatMap(m=>lookup.get(normalize(m[0]))??[]))];
  return {page:i+1,candidates,workerId:candidates.length===1?candidates[0]:null,checked:false,blocked:candidates.length>1};
 });
}
export function makePayrollPlan(pages:PageMatch[],workers:PayrollWorker[],pageCount:number):PayrollGroup[]{
 if(pageCount<1||pages.length!==pageCount||new Set(pages.map(p=>p.page)).size!==pageCount||pages.some(p=>p.page<1||p.page>pageCount||!Number.isInteger(p.page)))throw new Error('El lote no contiene todas las páginas.');
 const allowed=new Set(workers.map(w=>w.id));const groups=new Map<string,number[]>();
 for(const p of pages){
   if(p.blocked)throw new Error('Hay páginas con varios trabajadores o identidad no verificada. Es necesario resolverlas antes de publicar.');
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
