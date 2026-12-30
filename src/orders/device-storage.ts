// Pedidos storage is isolated from Comandas and the worker portal. No password is stored.
export const ORDERS_SESSION_KEY='fornroca-pedidos-auth';
const TRUST=ORDERS_SESSION_KEY+'-authorized-device';
const keys=[ORDERS_SESSION_KEY,ORDERS_SESSION_KEY+'-user',ORDERS_SESSION_KEY+'-code-verifier'];
const read=(s:Storage|null,key:string)=>{try{return s?.getItem(key)??null}catch{return null}};
const remove=(s:Storage|null,key:string)=>{try{s?.removeItem(key)}catch{/* blocked browser storage */}};
function available(s:Storage|null){if(!s)return false;const key=ORDERS_SESSION_KEY+'-probe';try{s.setItem(key,'1');s.removeItem(key);return true}catch{return false}}
export function createOrdersDeviceStorage(local:Storage|null,tab:Storage|null){
 const permanent=available(local),temporary=available(tab),memory=new Map<string,string>();
 // The old release stored legitimate sessions in localStorage. Keep them intact.
 // A tab-only login takes priority over an old remembered session.
 let trusted=permanent&&!read(tab,ORDERS_SESSION_KEY)&&Boolean(read(local,ORDERS_SESSION_KEY)||read(local,TRUST));
 const target=()=>trusted?local:temporary?tab:null;
 const clear=()=>{for(const k of [...keys,TRUST]){remove(local,k);remove(tab,k);memory.delete(k)}trusted=false};
 const storage={getItem(key:string){return memory.has(key)?memory.get(key)!:read(target(),key)},setItem(key:string,value:string){try{const s=target();if(!s)throw Error('Storage unavailable');s.setItem(key,value);memory.delete(key)}catch{remove(target(),key);memory.set(key,value)}},removeItem(key:string){remove(target(),key);memory.delete(key);if(key===ORDERS_SESSION_KEY){remove(local,key);remove(tab,key);remove(local,TRUST)}}};
 return {canRemember:permanent,choose(remember:boolean){clear();trusted=remember&&permanent;if(trusted){try{local!.setItem(TRUST,'1')}catch{trusted=false}}},clear,rememberCurrent(){
   if(!permanent||!storage.getItem(ORDERS_SESSION_KEY))return false;
   const values=keys.map(k=>[k,storage.getItem(k)] as const);try{for(const [k,v] of values)if(v!==null)local!.setItem(k,v);local!.setItem(TRUST,'1');for(const[k]of values){remove(tab,k);memory.delete(k)}trusted=true;return true}catch{for(const[k]of values)remove(local,k);remove(local,TRUST);return false}
 },useCurrentTemporarily(){const values=keys.map(k=>[k,storage.getItem(k)] as const);for(const [k,v] of values){remove(local,k);remove(tab,k);memory.delete(k);if(v!==null){try{if(!temporary)throw Error('Storage unavailable');tab!.setItem(k,v)}catch{memory.set(k,v)}}}remove(local,TRUST);trusted=false;},savedForNextVisit:()=>trusted&&!!read(local,ORDERS_SESSION_KEY),storage};
}
function browserStorage(key:'localStorage'|'sessionStorage'){try{return typeof window==='undefined'?null:window[key]}catch{return null}}
export const ordersDeviceStorage=createOrdersDeviceStorage(browserStorage('localStorage'),browserStorage('sessionStorage'));
