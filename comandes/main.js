
import { client, accessStorage } from "./auth.js";
import { ACCOUNTS, accountForRoute, managedAccounts, validPassword } from "../supabase/functions/_shared/comandas-accounts.js";
(function(){



const LOGO_SRC = "/comandes/icon-192.png";

/*CORE-START*/
const STORES = ["Montilivi","Cangibert","Pl.Barco","Font Pólvora"];
const FONT = "Font Pólvora";
const FIXED_ALL_CLOSED = ["01-01","12-25"];
function pad2(n){return String(n).padStart(2,"0");}
function fmtDate(d){return d.getFullYear()+"-"+pad2(d.getMonth()+1)+"-"+pad2(d.getDate());}
function monthKeyOf(ds){return ds.slice(0,7);}
function dayOf(ds){return parseInt(ds.slice(8,10),10);}
function addDays(d,n){const r=new Date(d);r.setDate(r.getDate()+n);return r;}
function prevMonthKey(mkey){const [y,m]=mkey.split("-").map(Number);const d=new Date(y,m-2,1);return d.getFullYear()+"-"+pad2(d.getMonth()+1);}
function dayType(ds){const g=new Date(ds+"T00:00:00").getDay();return (g===0||g===6)?"we":"wd";}
function isClosed(store, ds, holidays){
  if(FIXED_ALL_CLOSED.indexOf(ds.slice(5))>=0) return true;
  if(store===FONT){
    if(new Date(ds+"T00:00:00").getDay()===0) return true;
    if((holidays||[]).some(h=>h.date===ds)) return true;
  }
  return false;
}
// Production follows the delivery being prepared, not the next order-editing window.
function productionDate(now,daysOff){
  let day=addDays(now,now.getHours()<7?0:1);
  while(STORES.every(store=>isClosed(store,fmtDate(day),daysOff)))day=addDays(day,1);
  return fmtDate(day);
}
function deliveryCutoff(date,config){
  const cutoff=addDays(new Date(date+"T00:00:00"),-1);
  cutoff.setHours(config.cutoffHour,config.cutoffMinute,0,0);
  return cutoff;
}
function productionPhase(date,now,config,target){
  if(STORES.every(store=>isClosed(store,date,config.holidays)))return "closed_day";
  if(now>=deliveryCutoff(date,config))return "final";
  return date===target?"live":"future";
}
function normalizeStanding(raw){
  if(!raw) return [{from:"2000-01-01",wd:{},we:{}}];
  if(Array.isArray(raw)) return raw;
  return [{from:"2000-01-01",wd:raw,we:raw}];
}
function pickVersion(versions, ds){
  const vs=versions.slice().sort((a,b)=>a.from<b.from?-1:1);
  let cur={from:"0000-01-01",wd:{},we:{}};
  vs.forEach(v=>{ if(v.from<=ds) cur=v; });
  return cur;
}
function getProfile(versions, ds){ const v=pickVersion(versions,ds); return (v&&v[dayType(ds)])||{}; }
function withProfileChange(versions, fromDate, type, newProfile){
  const vs=versions.slice().sort((a,b)=>a.from<b.from?-1:1);
  const cur=pickVersion(vs,fromDate);
  const nv={from:fromDate, wd:Object.assign({},cur.wd), we:Object.assign({},cur.we)};
  nv[type]=Object.assign({},newProfile);
  const idx=vs.findIndex(v=>v.from===fromDate);
  if(idx>=0) vs[idx]=nv; else vs.push(nv);
  vs.sort((a,b)=>a.from<b.from?-1:1);
  return vs;
}
// Effective from 2027 so previously delivered/settled orders never change.
function isDoubleDelivery(ds){
  return typeof ds==="string"&&ds>="2027-01-01"&&(ds.slice(5)==="12-24"||ds.slice(5)==="12-31");
}
function resolveDayLine(rec, profile, pid, ds){
  const c=rec&&rec[pid]?Number(rec[pid].c)||0:Number(profile&&profile[pid])||0;
  const e=isDoubleDelivery(ds)?c:rec&&rec[pid]?Number(rec[pid].e)||0:0;
  return {c,e};
}
function dayUnits(store, ds, rec, versions, holidays, catalog){
  const out={};
  if(isClosed(store,ds,holidays)){ catalog.forEach(p=>out[p.id]=0); return out; }
  const profile=getProfile(versions,ds);
  catalog.forEach(p=>{ const l=resolveDayLine(rec,profile,p.id,ds); out[p.id]=l.c+l.e; });
  return out;
}
function getAb(rec, pid){
  const v=rec&&rec[pid];
  if(typeof v==="number") return {n:0,r:v};
  if(v&&typeof v==="object") return {n:Number(v.n)||0,r:Number(v.r)||0};
  return {n:0,r:0};
}
function computeBilling(units, catalog, discountPct, includesVat, excludedProducts=[]){
  let suma=0; const groups={}, excluded=new Set(excludedProducts);
  catalog.forEach(p=>{
    const u=units[p.id]||0; if(!u||excluded.has(p.id)) return;
    const line=u*p.price; suma+=line;
    const after=line*(1-discountPct/100);
    const r=(p.iva==null?4:Number(p.iva));
    const g=groups[r]||(groups[r]={rate:r,base:0,vat:0});
    if(includesVat){ const b=after/(1+r/100); g.base+=b; g.vat+=after-b; }
    else { g.base+=after; g.vat+=after*r/100; }
  });
  const vatGroups=Object.keys(groups).map(k=>groups[k]).sort((a,b)=>a.rate-b.rate);
  const base=vatGroups.reduce((s,g)=>s+g.base,0), vat=vatGroups.reduce((s,g)=>s+g.vat,0);
  return {suma, discount:suma*discountPct/100, base, vatGroups, vat, total:base+vat};
}
/*CORE-END*/

const HOLIDAYS_2027 = [
["2027-01-01","Año Nuevo"],["2027-01-06","Reyes"],["2027-03-26","Viernes Santo"],["2027-03-29","Lunes de Pascua"],
["2027-05-01","Fiesta del Trabajo"],["2027-06-24","Sant Joan"],["2027-07-26","Festa Major de Sant Jaume (Girona)"],
["2027-09-11","Diada de Cataluña"],["2027-10-12","Fiesta Nacional de España"],["2027-10-29","Sant Narcís (Girona)"],
["2027-11-01","Todos los Santos"],["2027-12-06","Día de la Constitución"],["2027-12-08","Inmaculada"],["2027-12-25","Navidad"]
];
const DEFAULT_CONFIG = {cutoffHour:21,cutoffMinute:0,discountPct:30,pricesIncludeVat:true,vatMigrated:true,holidays:[],excludedProducts:[]};

let state = {role:null, catalog:null, config:null};
let adminTab="catalog", storeTab="order";
let access=null;
const seen = new Map();
const validId = id=>typeof id==='string' && /^p[0-9]+$/.test(id);
const qty = v=>Number.isFinite(Number(v)) ? Math.max(0,Math.min(99999,Math.floor(Number(v)))) : 0;
function profile(raw){return Object.fromEntries(Object.entries(raw||{}).filter(([id])=>validId(id)).map(([id,v])=>[id,qty(v)]));}
const PRODUCT_IDS=Object.freeze(Array.from({length:31},(_,i)=>'p'+i));
function cleanCatalog(v){
  if(!Array.isArray(v)||v.length!==PRODUCT_IDS.length)throw new Error('El catálogo debe tener los 31 artículos originales');
  const byId=new Map();
  for(const p of v){
    if(!p||!PRODUCT_IDS.includes(p.id)||byId.has(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>200||!Number.isFinite(Number(p.price))||Number(p.price)<0||!Number.isFinite(Number(p.iva)))throw new Error('Producto no válido');
    byId.set(p.id,{id:p.id,name:p.name,price:Number(p.price),iva:Number(p.iva)});
  }
  return PRODUCT_IDS.map(id=>byId.get(id));
}
function cleanConfig(v){return {cutoffHour:Math.min(23,qty(v.cutoffHour)),cutoffMinute:Math.min(59,qty(v.cutoffMinute)),discountPct:Math.min(100,Math.max(0,Number(v.discountPct)||0)),pricesIncludeVat:!!v.pricesIncludeVat,vatMigrated:true,excludedProducts:[...new Set((Array.isArray(v.excludedProducts)?v.excludedProducts:[]).filter(validId))].slice(0,1000),holidays:(Array.isArray(v.holidays)?v.holidays:[]).filter(h=>h&&/^\d{4}-\d{2}-\d{2}$/.test(h.date)&&typeof h.name==='string').map(h=>({date:h.date,name:h.name.slice(0,200)}))};}
function cleanValue(k,v){
  if(k==='catalog')return cleanCatalog(v);
  if(k==='config')return cleanConfig(v);
  if(k.startsWith('standing:'))return (Array.isArray(v)?v:[]).filter(x=>x&&/^\d{4}-\d{2}-\d{2}$/.test(x.from)).map(x=>({from:x.from,wd:profile(x.wd),we:profile(x.we)}));
  if(k.startsWith('order:')||k.startsWith('returns:'))return Object.fromEntries(Object.entries(v||{}).filter(([d,r])=>/^([1-9]|[12][0-9]|3[01])$/.test(d)&&r&&typeof r==='object').map(([d,r])=>[d,{...Object.fromEntries(Object.entries(r).filter(([id,line])=>validId(id)&&line&&typeof line==='object').map(([id,l])=>[id,k.startsWith('order:')?{c:qty(l.c),e:qty(l.e)}:{n:qty(l.n),r:qty(l.r)}])),_t:Math.max(0,Number(r._t)||0)}]));
  return v;
}
const backend={
 async productionSnapshot(keys){
   const {data,error}=await client.from('comandas_kv').select('key,value').in('key',keys);
   if(error)throw error;
   return new Map((data||[]).map(row=>[row.key,cleanValue(row.key,row.value)]));
 },
 async get(k){const {data,error}=await client.from('comandas_kv').select('value,updated_at').eq('key',k).maybeSingle();if(error)throw error;seen.set(k,data?.updated_at??null);return data?cleanValue(k,data.value):null;},
 async set(k,v){
   if(!seen.has(k))await this.get(k);
   const last=seen.get(k), updated_at=new Date(Math.max(Date.now(),last?new Date(last).getTime()+1:0)).toISOString();
   const row={key:k,value:cleanValue(k,v),updated_at};
   const q=last===null?client.from('comandas_kv').insert(row):client.from('comandas_kv').update({value:row.value,updated_at}).eq('key',k).eq('updated_at',last);
   const {data,error}=await q.select('updated_at').maybeSingle();if(error||!data)throw error||new Error('Cambio simultáneo. Recarga antes de guardar.');seen.set(k,data.updated_at);return true;
 },
 async list(prefix){const {data,error}=await client.from('comandas_kv').select('key').like('key',prefix+'%');if(error)throw error;return data.map(x=>x.key);}
};
async function sGet(key){return backend.get(key);}
async function sSet(key,value){try{return await backend.set(key,value);}catch(e){console.error('No se guardó:',e.message);return false;}}
const K={order:(s,m)=>"order:"+s+":"+m, ret:(s,m)=>"returns:"+s+":"+m, standing:s=>"standing:"+s};
async function loadOrderMonth(s,m){return (await sGet(K.order(s,m)))||{};}
async function loadReturnsMonth(s,m){return (await sGet(K.ret(s,m)))||{};}
async function loadStanding(s){return normalizeStanding(await sGet(K.standing(s)));}

/* ---------- utilidades ---------- */
const $=id=>document.getElementById(id);
const qsa=sel=>Array.prototype.slice.call(document.querySelectorAll(sel));
function esc(s){return String(s).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");}
function num(v){return qty(v);}
function shopQuantity(role,value,name,label,automatic=false){
  const desc=esc(name+" · "+label);
  return '<input class="fr-num-input fr-shop-quantity" type="number" min="0" max="99999" inputmode="numeric" value="'+value+'" data-role="'+role+'" aria-label="'+desc+'"'+(automatic?' readonly aria-readonly="true" title="Extra automático igual a Diario"':'')+'/>'+
    (automatic?'<span class="fr-mobile-qty fr-auto-qty" aria-label="'+desc+': '+value+'. Automático" title="Extra automático igual a Diario">'+value+'</span>':'<button type="button" class="fr-mobile-qty" data-edit-item aria-label="'+desc+': '+value+'. Modificar cantidades">'+value+'</button>');
}
function closedShopQuantity(name,label){
  const desc=esc(name+" · "+label+": 0. Tienda cerrada");
  return '<span class="fr-desktop-name fr-mono">0</span><span class="fr-mobile-qty fr-closed-qty" aria-label="'+desc+'">0</span>';
}
const shopOrderHeader=()=>'<thead><tr><th>Artículo</th><th style="text-align:center;"><span class="fr-desktop-name">Comanda fija</span><span class="fr-mobile-heading">Diario</span></th><th style="text-align:center;">Extra</th></tr></thead>';
function shopName(name){
  return '<span class="fr-desktop-name fr-pname">'+esc(name)+'</span><span class="fr-mobile-name">'+esc(name)+'</span>';
}
function syncShopQuantity(input){
  const summary=input.parentElement.querySelector(".fr-mobile-qty");
  if(summary){summary.textContent=num(input.value);summary.setAttribute("aria-label",input.getAttribute("aria-label")+": "+num(input.value)+(input.readOnly?". Automático":". Modificar cantidades"));}
}
function bindShopEditor(table){
  if(table.dataset.editorBound)return;
  table.dataset.editorBound="true";
  table.addEventListener("input",event=>{
    if(event.target.matches("input[data-role]"))syncShopQuantity(event.target);
  });
  table.addEventListener("click",event=>{
    const button=event.target.closest("[data-edit-item]");
    if(button&&table.contains(button))openShopEditor(button.closest("tr"),button);
  });
}
function openShopEditor(row,trigger){
  if(!row||$("fr-shop-editor"))return;
  const product=state.catalog.find(p=>p.id===row.dataset.pid);
  if(!product)return;
  const input=trigger.parentElement.querySelector("input[data-role]");
  if(!input||input.readOnly||!row.contains(input))return;
  const role=input.dataset.role;
  if((role==="c"||role==="e")&&!shopOrderOpen()){void advanceShopOrder();return;}
  const config={c:["Diario","Se repite a partir de esta entrega"],e:["Extra","Solo para esta entrega"],n:["No servido","Unidades que no han llegado"],r:["Devuelto","Unidades devueltas"]};
  if(!Object.hasOwn(config,role))return;
  const [label,hint]=config[role], saved=num(input.value);
  const dialog=document.createElement("dialog");
  dialog.id="fr-shop-editor";
  dialog.className="fr-shop-editor fr-single-editor "+(role==="e"||role==="r"?"fr-extra-editor":"fr-daily-editor");
  dialog.setAttribute("aria-labelledby","fr-editor-title");
  dialog.innerHTML='<header class="fr-editor-head"><div><p class="fr-editor-kicker">Modificar '+label+'</p><h2 id="fr-editor-title">'+esc(product.name)+'</h2></div><button type="button" class="fr-editor-close" aria-label="Cerrar sin guardar">×</button></header>'+
    '<div class="fr-editor-sections"><section class="fr-editor-field"><div class="fr-editor-label">'+label+'</div><p>'+hint+'</p><div class="fr-editor-counter"><button type="button" data-edit-step="-1" aria-label="Restar '+label+'">−</button><input type="number" inputmode="numeric" min="0" max="99999" data-edit-value aria-label="Cantidad '+label+'" value="'+saved+'"><button type="button" data-edit-step="1" aria-label="Añadir '+label+'">+</button></div></section></div>'+
    '<p class="fr-editor-error" role="alert"></p><footer class="fr-editor-actions"><button type="button" class="fr-editor-cancel">Cancelar</button><button type="button" class="fr-editor-apply">Guardar cambios</button></footer>';
  root().appendChild(dialog);
  const field=dialog.querySelector("[data-edit-value]");
  const finish=()=>{dialog.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});};
  const close=()=>{if(dialog.open)dialog.close();else finish();};
  dialog.addEventListener("close",finish,{once:true});
  dialog.querySelector(".fr-editor-close").addEventListener("click",close);
  dialog.querySelector(".fr-editor-cancel").addEventListener("click",close);
  dialog.addEventListener("click",event=>{
    const button=event.target.closest("[data-edit-step]");
    if(!button)return;
    field.value=num(num(field.value)+Number(button.dataset.editStep));
  });
  dialog.querySelector(".fr-editor-apply").addEventListener("click",()=>{
    if(!row.isConnected||!input.isConnected){close();return;}
    if((role==="c"||role==="e")&&!shopOrderOpen()){
      close();toast("El plazo de esta entrega ha terminado.");void advanceShopOrder();return;
    }
    const newValue=num(field.value), current=num(input.value);
    if(newValue!==saved&&current!==saved&&current!==newValue){
      dialog.querySelector(".fr-editor-error").textContent="La cantidad ha cambiado en otro dispositivo. Cierra y vuelve a abrir para revisar el valor actualizado.";
      return;
    }
    if(newValue!==saved&&newValue!==current){
      input.value=newValue;
      input.dispatchEvent(new Event("input",{bubbles:true}));
    }
    close();
  });
  dialog.showModal();
}
function money(n){return (Math.round(n*100)/100).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+" €";}
function dateHuman(ds){return new Date(ds+"T00:00:00").toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'});}
function monthHuman(mk){const [y,m]=mk.split("-").map(Number);return new Date(y,m-1,1).toLocaleDateString('es-ES',{month:'long',year:'numeric'});}
function stampTime(t){return new Date(t).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}
function toast(msg){const t=document.createElement("div");t.className="fr-toast";t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),3200);}
function setStatus(id,msg,cls){const el=$(id);if(!el)return;el.textContent=msg;el.className="fr-stamp "+(cls||"open");}
function wave(){return '<svg class="fr-wave" viewBox="0 0 600 16" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><path d="M0,8 C100,16 200,0 300,8 C400,16 500,0 600,8" stroke="#dda73b" stroke-width="3" fill="none" stroke-linecap="round"/></svg>';}
function root(){return $("fr-root");}
function madridNow(){return new Date(new Date().toLocaleString("en-US",{timeZone:"Europe/Madrid"}));}
function getTargetOrderDate(){
  const now=madridNow(); const cutoff=new Date(now);
  cutoff.setHours(state.config.cutoffHour,state.config.cutoffMinute,0,0);
  const before=now<cutoff;
  return {target:fmtDate(before?addDays(now,1):addDays(now,2)), closesAt:cutoff, cutoffToday:before};
}
function holidays(){return state.config.holidays||[];}

/* ---------- rutas ---------- */
function safeDecode(v){try{return decodeURIComponent(v);}catch{return "";}}
function hashRoute(){
  const h=location.hash.replace(/^#/,""); if(!h) return null;
  const parts=h.split("/"); const type=parts[0], name=parts[1];
  if(type==="tienda" && name && STORES.indexOf(safeDecode(name))>=0) return {type:"store",name:safeDecode(name)};
  if(type==="obrador") return {type:"obrador"};
  if(type==="admin") return {type:"admin"};
  return null;
}
function setRoute(role){
  if(!allowed(role))return toast("Acceso no autorizado");
  state.role=role;
  if(role&&role.type==="store") location.hash="tienda/"+encodeURIComponent(role.name);
  else if(role&&role.type==="obrador") location.hash="obrador";
  else if(role&&role.type==="admin") location.hash="admin";
  else location.hash="";

  render();
}
async function copyLink(hash){
  const url=location.href.split("#")[0]+"#"+hash; let ok=false;
  try{ if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(url);ok=true;} }catch(e){}
  if(!ok){ try{ const ta=document.createElement("textarea");ta.value=url;ta.style.position="fixed";ta.style.opacity="0";document.body.appendChild(ta);ta.focus();ta.select();ok=document.execCommand("copy");document.body.removeChild(ta);}catch(e){} }
  toast(ok?"Enlace copiado ✓ Envíalo por WhatsApp a la tienda":url);
}
function allowed(r){return !!access&&!!r&&(access.role==='admin'||(access.role==='obrador'&&r.type==='obrador')||(access.role==='store'&&r.type==='store'&&r.name===access.store));}
function defaultRoute(){return access.role==='store'?{type:'store',name:access.store}:{type:access.role};}
function login(message=''){
  state.role=null; obradorDate=null;obradorRenderId++; access=null;state.catalog=null;state.config=null;ordCtx=null;retCtx=null;window._arch=null;window._closing=null;seen.clear();
  const selected=accountForRoute(hashRoute());
  root().innerHTML='<div class="fr-shell">'+topbar('Acceso interno')+'<div class="fr-ticket"><div class="fr-ticket-body"><h1 class="fr-h2">Comandas · acceso privado</h1><p class="fr-muted">Solo para personal autorizado de Forn Roca.</p><form id="fr-login"><div class="fr-field"><label for="fr-account">Acceso</label><select id="fr-account" required><option value="">Selecciona tu tienda o función</option>'+ACCOUNTS.map(a=>'<option value="'+a.id+'"'+(selected?.id===a.id?' selected':'')+'>'+esc(a.label)+'</option>').join('')+'</select></div><div class="fr-field"><label for="fr-password">Contraseña</label><input id="fr-password" type="password" autocomplete="current-password" required></div><label class="fr-remember" for="fr-remember"><input id="fr-remember" type="checkbox" aria-describedby="fr-remember-help"'+(accessStorage.canRemember?'':' disabled')+'><span>Recordar mi acceso en este dispositivo</span></label><p class="fr-muted fr-remember-help" id="fr-remember-help">'+(accessStorage.canRemember?'Márcalo solo en un dispositivo de confianza. Pulsa Salir para cerrar la sesión.':'Este navegador no permite recordar el acceso de forma permanente.')+'</p><button class="fr-btn fr-btn-primary fr-btn-block">Entrar</button></form><p id="fr-auth-status" role="alert"></p></div></div></div>';
  $('fr-auth-status').textContent=message;
  $('fr-login').addEventListener('submit',async e=>{e.preventDefault();const button=e.target.querySelector('button');const account=ACCOUNTS.find(a=>a.id===$('fr-account').value);if(!account)return;button.disabled=true;$('fr-auth-status').textContent='Comprobando…';try{const password=$('fr-password').value, remember=$('fr-remember').checked;$('fr-password').value='';accessStorage.choose(remember);const {error}=await client.auth.signInWithPassword({email:account.email,password});if(error)throw error;await init();if(remember&&access&&!accessStorage.savedForNextVisit())toast('El navegador no ha podido conservar el acceso.');}catch{const status=$('fr-auth-status');if(status)status.textContent='No se ha podido iniciar sesión. Comprueba tus datos.';button.disabled=false;}});
}
async function logout(){if(dirty())return toast("Hay cambios pendientes. Espera al guardado o recarga si falló.");clearTimeout(ordTimer);clearTimeout(retTimer);try{await client.auth.signOut({scope:'local'});}finally{accessStorage.clear();login();}}
async function initializeSeed(){
  if(access?.role!=='admin')return;
  try{
    const file=$('fr-seed').files[0];if(!file||file.size>1000000)throw new Error('Selecciona el archivo inicial');
    const seed=JSON.parse(await file.text()),catalog=cleanCatalog(seed.catalog);if(!catalog.length||new Set(catalog.map(p=>p.id)).size!==catalog.length)throw new Error('Catálogo no válido');
    const from=fmtDate(addDays(new Date(),1));
    const rows=[{key:'config',value:DEFAULT_CONFIG},{key:'catalog',value:catalog},...STORES.map(store=>{if(!seed.standing||!Object.hasOwn(seed.standing,store))throw new Error('Falta una tienda');const p=profile(seed.standing[store]);return {key:K.standing(store),value:[{from,wd:p,we:p}]};})];
    // Atomic insert; a conflict aborts all rows, never replaces existing data.
    const {error}=await client.from('comandas_kv').insert(rows);if(error)throw error;
    await init();
  }catch(e){toast('No se importó: '+(e.message||'error'));}
}
async function init(){
  if(!client)return renderError(new Error('Configuración no disponible'));
  try{
    const {data,error}=await client.auth.getUser();if(error||!data.user)return login();
    const result=await client.from('comandas_access').select('role,store').eq('user_id',data.user.id).maybeSingle();
    if(result.error||!result.data||!['store','obrador','admin'].includes(result.data.role)){try{await client.auth.signOut({scope:'local'});}finally{accessStorage.clear();}return login('Tu cuenta no tiene acceso a Comandas. Contacta con Administración.');}
    access=result.data;
    const cat=await sGet('catalog'), cfg=await sGet('config');
    if(!cat||!cfg){
      root().innerHTML='<div class="fr-shell">'+topbar('Puesta en marcha')+'<div class="fr-ticket"><div class="fr-ticket-body"><h1 class="fr-h2">Comandas pendientes de configurar</h1>'+(access.role==='admin'?'<p class="fr-muted">Importa el archivo JSON inicial privado. No se sobrescriben registros.</p><input type="file" id="fr-seed" accept="application/json,.json"><button class="fr-btn fr-btn-primary" onclick="FR.initializeSeed()">Importar datos iniciales</button><div id="fr-access-panel" style="margin-top:20px;"></div>':'<p>Administración debe configurar el catálogo antes de empezar.</p>')+'<p><button class="fr-btn fr-btn-secondary" onclick="FR.goHome()">Salir</button></p></div></div></div>';if(access.role==='admin')void renderAccessAccounts('fr-access-panel');return;
    }
    state.catalog=cat;state.config=cfg;
    const requested=hashRoute();state.role=allowed(requested)?requested:defaultRoute();
    if(requested&&!allowed(requested))toast('Sin permiso para ese acceso.');
    if(access.role==='admin')await autoArchive();
    await render();
  }catch(e){renderError(e);}
}
function renderError(e){
  root().innerHTML='<div class="fr-shell">'+topbar("Sin conexión")+'<div class="fr-ticket"><div class="fr-ticket-body"><div class="fr-h2">No se pueden cargar los datos</div><div class="fr-muted">Comprueba la conexión a internet. No se ha modificado nada.</div><button class="fr-btn fr-btn-primary fr-btn-block" style="margin-top:14px;" onclick="FR.reload()">Reintentar</button></div></div></div>';
  console.error(e);
}
function topbar(sub){
  return '<div class="fr-header"><div class="fr-topbar"><div class="fr-brand"><img src="'+LOGO_SRC+'" alt="Forn Roca"/><div class="meta"><p>'+sub+'</p></div></div>'+
    (access?'<button class="fr-exit" onclick="FR.goHome()">Salir</button>':'')+'</div>'+wave()+'</div>'+
    '';
}

/* ---------- inicio ---------- */
/* ---------- tienda ---------- */
let ordCtx=null, retCtx=null, ordTimer=null, retTimer=null, saving=false;
let advancingShop=false, displayedOrderTarget=null;
function shopOrderOpen(){return !!ordCtx&&ordCtx.target===getTargetOrderDate().target;}
async function advanceShopOrder(){
  if(advancingShop||dirty()||!allowed(state.role)||state.role.type!=="store"||storeTab!=="order"||!displayedOrderTarget||displayedOrderTarget===getTargetOrderDate().target)return;
  advancingShop=true;
  const dialog=$("fr-shop-editor");if(dialog?.open)dialog.close();
  try{await renderStoreOrder(state.role.name);}catch(e){renderError(e);}finally{advancingShop=false;}
}
function dirty(){return saving||!!(ordCtx&&Object.keys(ordCtx.dirty).length)||!!(retCtx&&Object.keys(retCtx.dirty).length);}
window.addEventListener("beforeunload",e=>{if(dirty()){e.preventDefault();e.returnValue="";}});

async function renderStore(store){
  root().innerHTML='<div class="fr-shell fr-shop">'+topbar(store)+'<div class="fr-tabs">'+
   '<button type="button" class="fr-tab '+(storeTab==='order'?'active':'')+'" aria-pressed="'+(storeTab==='order')+'" onclick="FR.setStoreTab(\''+store+'\',\'order\')">Comanda</button>'+
   '<button type="button" class="fr-tab '+(storeTab==='returns'?'active':'')+'" aria-pressed="'+(storeTab==='returns')+'" onclick="FR.setStoreTab(\''+store+'\',\'returns\')">Abonos</button></div><div id="fr-store-panel"></div></div>';
  if(storeTab==='returns') await renderStoreReturns(store); else await renderStoreOrder(store);
}

function historyDates(today){return Array.from({length:7},(_,i)=>fmtDate(addDays(new Date(today+"T00:00:00"),-i)));}
function historyDay(store,ds,rec,returned,versions,daysOff,catalog){
  const closed=isClosed(store,ds,daysOff), fixed=getProfile(versions,ds);
  const products=new Map(catalog.map(p=>[p.id,p.name]));
  // Preserve evidence of recorded product IDs even if later removed from catalog.
  for(const id of [...Object.keys(rec||{}),...Object.keys(fixed),...Object.keys(returned||{})])if(validId(id)&&!products.has(id))products.set(id,"Artículo "+id+" (fuera de catálogo)");
  const lines=Array.from(products,([id,name])=>{const l=closed?{c:0,e:0}:resolveDayLine(rec,fixed,id,ds), ab=getAb(returned,id);return {id,name,...l,total:l.c+l.e,n:ab.n,r:ab.r};});
  const total=lines.reduce((sum,l)=>sum+l.total,0);
  return {ds,closed,submitted:!!rec?._t,last:rec?._t||null,total,lines};
}
const historyPanel=()=>'<div class="fr-ticket"><div class="fr-ticket-body"><div class="fr-h2">Historial · últimos 7 días</div><div id="fr-history" class="fr-muted">Cargando…</div></div></div>';
async function renderStoreOrder(store){
  const info=getTargetOrderDate(), target=info.target;
  displayedOrderTarget=target;
  const panel=$("fr-store-panel"); if(!panel) return;
  const closesStr=info.closesAt.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
  ordCtx=null;
  if(isClosed(store,target,holidays())){
    panel.innerHTML='<div class="fr-ticket"><div class="fr-ticket-body"><div class="fr-closedbox">Tienda cerrada el '+dateHuman(target)+'.<div class="fr-muted" style="margin-top:6px;font-family:inherit;">No hace falta hacer comanda ese día.</div></div><div class="fr-scroll"><table class="fr-table" id="fr-order-closed">'+shopOrderHeader()+'<tbody>'+state.catalog.map(p=>'<tr data-pid="'+p.id+'"><td>'+shopName(p.name)+'</td><td style="text-align:center;">'+closedShopQuantity(p.name,'Diario')+'</td><td style="text-align:center;">'+closedShopQuantity(p.name,'Extra')+'</td></tr>').join("")+'</tbody></table></div></div></div>'+historyPanel();
    void renderStoreHistory(store);
    return;
  }
  const mkey=monthKeyOf(target);
  const month=await loadOrderMonth(store,mkey), versions=await loadStanding(store);
  if($("fr-store-panel")!==panel||state.role?.type!=="store"||state.role.name!==store||storeTab!=="order")return;
  const rec=month[dayOf(target)]||null, profile=getProfile(versions,target), type=dayType(target);
  ordCtx={store,target,dirty:{}};
  panel.innerHTML='<div class="fr-ticket"><div class="fr-ticket-body">'+
   '<div class="fr-row-between"><div><div class="fr-h2" style="margin-bottom:2px;">Comanda para '+dateHuman(target)+'</div><div class="fr-muted">Se cierra cada día a las '+closesStr+'h · se guarda sola</div></div><span class="fr-stamp open" id="fr-save-status" role="status" aria-live="polite"><span class="dot"></span>Al día</span></div>'+
   '<div class="fr-muted fr-order-context" style="margin-top:8px;"><b>Diario:</b> se repite ('+(type==='we'?'fin de semana':'lunes a viernes')+'). Cambia desde esta entrega. <b>Extra:</b> solo para esta entrega.</div>'+
   (isDoubleDelivery(target)?'<div class="fr-double-notice" role="note"><strong>Comanda doble especial</strong> · Extra copia automáticamente Diario por la festividad de mañana.</div>':'')+
   '<table class="fr-table" id="fr-order-table">'+shopOrderHeader()+'<tbody>'+
   state.catalog.map(p=>{const r=resolveDayLine(rec,profile,p.id,target);return '<tr data-pid="'+p.id+'"><td>'+shopName(p.name)+'</td><td style="text-align:center;">'+shopQuantity('c',r.c,p.name,'Diario')+'</td><td style="text-align:center;">'+shopQuantity('e',r.e,p.name,'Extra',isDoubleDelivery(target))+'</td></tr>';}).join("")+
   '</tbody></table><hr class="fr-divider"/><div class="fr-row-between"><div class="fr-muted">Total unidades: <b id="fr-total-units" aria-live="polite">0</b></div><div class="fr-muted" id="fr-last-mod">'+(rec&&rec._t?'Última modificación: '+stampTime(rec._t):'')+'</div></div></div></div>'+
   historyPanel();
  bindShopEditor($("fr-order-table"));
  qsa("#fr-order-table input").forEach(inp=>{
    inp.dataset.lastAccepted=inp.value;
    inp.addEventListener("input",()=>{
      if(!shopOrderOpen()){
        inp.value=inp.dataset.lastAccepted??"0";syncShopQuantity(inp);
        toast("El plazo de esta entrega ha terminado.");void advanceShopOrder();return;
      }
      const row=inp.closest("tr"), pid=row.dataset.pid, role=inp.dataset.role;
      if(isDoubleDelivery(ordCtx.target)){
        const daily=row.querySelector('[data-role="c"]'), extra=row.querySelector('[data-role="e"]');
        extra.value=num(daily.value);extra.dataset.lastAccepted=extra.value;syncShopQuantity(extra);
        if(role==="e")return;
      }
      inp.dataset.lastAccepted=inp.value;
      ordCtx.dirty[pid]=ordCtx.dirty[pid]||{}; ordCtx.dirty[pid][role]=true;
      recalcOrderTotals(); setStatus("fr-save-status","Guardando…","closed");
      clearTimeout(ordTimer); ordTimer=setTimeout(autoSaveOrder,700);
    });
  });
  recalcOrderTotals();
  void renderStoreHistory(store);
}
function recalcOrderTotals(){
  let u=0; qsa("#fr-order-table tbody tr").forEach(tr=>{u+=num(tr.querySelector('[data-role="c"]').value)+num(tr.querySelector('[data-role="e"]').value);});
  const el=$("fr-total-units"); if(el) el.textContent=u;
}
async function autoSaveOrder(){
  if(!ordCtx||!allowed({type:"store",name:ordCtx.store})||!Object.keys(ordCtx.dirty).length) return;
  if(saving){ordTimer=setTimeout(autoSaveOrder,700);return;} saving=true;
  const ctx=ordCtx, d=ctx.dirty; ctx.dirty={};
  const vals={}; qsa("#fr-order-table tbody tr").forEach(tr=>{vals[tr.dataset.pid]={c:num(tr.querySelector('[data-role="c"]').value),e:num(tr.querySelector('[data-role="e"]').value)};});
  const restore=()=>{ Object.keys(d).forEach(pid=>{ctx.dirty[pid]=Object.assign(ctx.dirty[pid]||{},d[pid]);}); setStatus("fr-save-status","Error al guardar","err"); };
  try{
    const mkey=monthKeyOf(ctx.target), day=dayOf(ctx.target);
    const month=await loadOrderMonth(ctx.store,mkey), versions=await loadStanding(ctx.store);
    const profile=getProfile(versions,ctx.target), existing=month[day]||null;
    const rec={}, newProfile=Object.assign({},profile); let changed=false;
    state.catalog.forEach(p=>{
      const base=resolveDayLine(existing,profile,p.id,ctx.target), dv=d[p.id]||{}, cur=vals[p.id]||base;
      const c=dv.c?cur.c:base.c, e=isDoubleDelivery(ctx.target)?c:dv.e?cur.e:base.e; rec[p.id]={c:c,e:e};
      if(dv.c && (Number(profile[p.id])||0)!==c){ newProfile[p.id]=c; changed=true; }
    });
    rec._t=Date.now(); month[day]=rec;
    if(!(await sSet(K.order(ctx.store,mkey),month))) return restore();
    if(changed){
      const nv=withProfileChange(versions,ctx.target,dayType(ctx.target),newProfile);
      if(!(await sSet(K.standing(ctx.store),nv))) return restore();
    }
    setStatus("fr-save-status","Guardado ✓","open");
    const lm=$("fr-last-mod"); if(lm) lm.textContent="Última modificación: "+stampTime(rec._t);
  }catch(e){ console.error(e); restore(); }finally{saving=false;}
}
async function renderStoreHistory(store){
  const el=$("fr-history"); if(!el) return;
  try{
    const today=fmtDate(new Date(new Date().toLocaleString("en-US",{timeZone:"Europe/Madrid"})));
    const dates=historyDates(today), keys=[...new Set(dates.map(monthKeyOf))];
    const [versions,months]=await Promise.all([loadStanding(store),Promise.all(keys.map(async mk=>[mk,await loadOrderMonth(store,mk),await loadReturnsMonth(store,mk)]))]);
    const cache=new Map(months.map(([mk,orders,returns])=>[mk,{orders,returns}]));
    const rows=dates.map(ds=>{const {orders,returns}=cache.get(monthKeyOf(ds));return historyDay(store,ds,orders[dayOf(ds)]||null,returns[dayOf(ds)]||null,versions,holidays(),state.catalog);});
    if($("fr-history")!==el||!allowed({type:"store",name:store}))return;
    el.innerHTML=rows.map(r=>{
      const status=r.closed?"Tienda cerrada":r.submitted?"Comanda guardada":r.total?"Comanda fija automática":"Sin comanda";
      const hasAbonos=r.lines.some(l=>l.n||l.r);
      const lines=r.lines.map(l=>'<tr data-pid="'+l.id+'"><td class="fr-pname">'+esc(l.name)+'</td><td class="fr-mono">'+l.c+'</td><td class="fr-mono">'+l.e+'</td><td class="fr-mono fr-bold">'+l.total+'</td>'+'<td class="fr-mono">'+l.n+'</td><td class="fr-mono">'+l.r+'</td>'+'</tr>').join("");
      return '<details class="fr-history-day"><summary><span><b>'+esc(dateHuman(r.ds))+'</b><small>'+status+'</small></span><span class="fr-mono">'+r.total+' ud</span></summary>'+
        '<div class="fr-history-body">'+(r.last?'<div class="fr-muted">Último guardado: '+stampTime(r.last)+'</div>':'')+
        '<div class="fr-scroll"><table class="fr-table"><thead><tr><th>Artículo</th><th class="fr-mono">Fija</th><th class="fr-mono">Extra</th><th class="fr-mono">Pedido</th><th class="fr-mono">No servido</th><th class="fr-mono">Devuelto</th></tr></thead><tbody>'+lines+'</tbody></table></div>'+
        '<div class="fr-muted">'+(hasAbonos?'Abonos registrados por la tienda.':'No constan abonos registrados.')+'</div></div></details>';
    }).join("");
  }catch(e){if($("fr-history")===el)el.textContent="No se pudo cargar el historial.";}
}

async function renderStoreReturns(store){
  const panel=$("fr-store-panel"); if(!panel) return;
  const today=fmtDate(new Date());
  retCtx={store:store,date:(retCtx&&retCtx.store===store&&retCtx.date)||today,dirty:{}};
  panel.innerHTML='<div class="fr-ticket"><div class="fr-ticket-body"><div class="fr-row-between"><div class="fr-h2" style="margin-bottom:2px;">Abonos</div><span class="fr-stamp open" id="fr-ret-status" role="status" aria-live="polite"><span class="dot"></span>Al día</span></div>'+
   '<div class="fr-muted">Anota lo que <b>no ha llegado</b> (No servido) o lo que <b>devuelves</b>. Se descuenta de la factura al precio base del producto. Se guarda solo.</div>'+
   '<div class="fr-field" style="margin-top:10px;max-width:240px;"><label>Día de la entrega</label><input type="date" id="fr-ret-date" value="'+retCtx.date+'" max="'+today+'"/></div>'+
   '<p class="fr-mobile-tap-hint">Toca la cantidad que quieras cambiar.</p><table class="fr-table" id="fr-returns-table-store"></table><div class="fr-muted" id="fr-ret-last" style="margin-top:8px;"></div></div></div>';
  $("fr-ret-date").addEventListener("change",async e=>{ if(dirty()){e.target.value=retCtx.date;return toast("Espera a que se guarden los cambios.");} retCtx.date=e.target.value||today; retCtx.dirty={}; await loadReturnsTable(); });
  await loadReturnsTable();
}
async function loadReturnsTable(){
  const t=$("fr-returns-table-store"); if(!t||!retCtx) return;
  if(isClosed(retCtx.store,retCtx.date,holidays())){ t.innerHTML='<tbody><tr><td><div class="fr-closedbox">Tienda cerrada ese día.</div></td></tr></tbody>'; return; }
  const month=await loadReturnsMonth(retCtx.store,monthKeyOf(retCtx.date)), rec=month[dayOf(retCtx.date)]||null;
  t.innerHTML='<thead><tr><th>Artículo</th><th style="text-align:center;">No servido</th><th style="text-align:center;">Devuelto</th></tr></thead><tbody>'+
   state.catalog.map(p=>{const a=getAb(rec,p.id);return '<tr data-pid="'+p.id+'"><td>'+shopName(p.name)+'</td><td style="text-align:center;">'+shopQuantity('n',a.n,p.name,'No servido')+'</td><td style="text-align:center;">'+shopQuantity('r',a.r,p.name,'Devuelto')+'</td></tr>';}).join("")+'</tbody>';
  const l=$("fr-ret-last"); if(l) l.textContent=(rec&&rec._t)?"Última modificación: "+stampTime(rec._t):"";
  bindShopEditor(t);
  qsa("#fr-returns-table-store input").forEach(inp=>{
    inp.addEventListener("input",()=>{
      const pid=inp.closest("tr").dataset.pid, role=inp.dataset.role;
      retCtx.dirty[pid]=retCtx.dirty[pid]||{}; retCtx.dirty[pid][role]=true;
      setStatus("fr-ret-status","Guardando…","closed"); clearTimeout(retTimer); retTimer=setTimeout(autoSaveReturns,700);
    });
  });
}
async function autoSaveReturns(){
  if(!retCtx||!allowed({type:"store",name:retCtx.store})||!Object.keys(retCtx.dirty).length) return;
  if(saving){retTimer=setTimeout(autoSaveReturns,700);return;} saving=true;
  const ctx=retCtx, d=ctx.dirty, date=ctx.date; ctx.dirty={};
  const vals={}; qsa("#fr-returns-table-store tbody tr").forEach(tr=>{ if(!tr.dataset.pid) return; vals[tr.dataset.pid]={n:num(tr.querySelector('[data-role="n"]').value),r:num(tr.querySelector('[data-role="r"]').value)}; });
  const restore=()=>{ Object.keys(d).forEach(pid=>{ctx.dirty[pid]=Object.assign(ctx.dirty[pid]||{},d[pid]);}); setStatus("fr-ret-status","Error al guardar","err"); };
  try{
    const mkey=monthKeyOf(date), day=dayOf(date), month=await loadReturnsMonth(ctx.store,mkey), existing=month[day]||null, rec={};
    state.catalog.forEach(p=>{ const b=getAb(existing,p.id), dv=d[p.id]||{}, cur=vals[p.id]||b; rec[p.id]={n:dv.n?cur.n:b.n, r:dv.r?cur.r:b.r}; });
    rec._t=Date.now(); month[day]=rec;
    if(!(await sSet(K.ret(ctx.store,mkey),month))) return restore();
    setStatus("fr-ret-status","Guardado ✓","open");
    const l=$("fr-ret-last"); if(l) l.textContent="Última modificación: "+stampTime(rec._t);
  }catch(e){ console.error(e); restore(); }finally{saving=false;}
}

/* ---------- obrador ---------- */
function dailyProduction(date,orders,versions,daysOff,catalog){
  const shops=STORES.map(store=>{
    const rec=orders[store]||null, closed=isClosed(store,date,daysOff);
    const units=dayUnits(store,date,rec,versions[store]||[],daysOff,catalog);
    const lines=catalog.map(p=>({id:p.id,name:p.name,units:units[p.id]||0}));
    return {store,closed,submitted:!!rec?._t,last:rec?._t||null,units,lines,total:lines.reduce((n,p)=>n+p.units,0)};
  });
  return {shops,grand:shops.reduce((n,shop)=>n+shop.total,0),products:catalog.map(p=>({id:p.id,name:p.name,total:shops.reduce((n,shop)=>n+(shop.units[p.id]||0),0)}))};
}
let obradorRenderId=0, obradorDate=null, obradorPollBusy=false;
async function renderObrador(selDate=obradorDate){
  const requestId=++obradorRenderId;
  const now=madridNow(), today=fmtDate(now);
  let date=selDate||productionDate(now,holidays());
  const keysFor=ds=>["catalog","config",...STORES.flatMap(store=>[K.order(store,monthKeyOf(ds)),K.standing(store)])];
  let values=await backend.productionSnapshot(keysFor(date));
  if(!values.get("config")||!values.get("catalog"))throw new Error("No se pudo leer la configuración de producción");
  const config=values.get("config"), catalog=values.get("catalog");
  if(!selDate){
    const refreshed=productionDate(now,config.holidays);
    if(refreshed!==date){if(monthKeyOf(refreshed)!==monthKeyOf(date))values=await backend.productionSnapshot(keysFor(refreshed));date=refreshed;}
  }
  if(requestId!==obradorRenderId||state.role?.type!=='obrador'||!allowed(state.role))return;
  state.config=config;state.catalog=catalog;
  const info=getTargetOrderDate(), day=dayOf(date), mkey=monthKeyOf(date), orders={},versions={};
  for(const store of STORES){orders[store]=values.get(K.order(store,mkey))?.[day]||null;versions[store]=normalizeStanding(values.get(K.standing(store)));}
  const {shops,grand,products}=dailyProduction(date,orders,versions,config.holidays,catalog);
  const rows=products.map(p=>'<tr><td class="fr-pname">'+esc(p.name)+'</td>'+shops.map(s=>'<td class="fr-mono">'+(s.units[p.id]||0)+'</td>').join('')+'<td class="fr-mono fr-bold">'+p.total+'</td></tr>').join('');
  const cards=shops.map(s=>{
    const status=s.closed?'Cerrada':s.submitted?'Comanda guardada':s.total?'Solo comanda fija':'Sin comanda';
    const detail=s.lines.map(p=>'<tr><td>'+esc(p.name)+'</td><td class="fr-mono">'+p.units+'</td></tr>').join('');
    return '<section class="fr-ticket fr-store-summary"><div class="fr-ticket-body"><div class="fr-row-between"><h2 class="fr-h2">'+esc(s.store)+'</h2><span class="fr-stamp '+(s.closed||!s.submitted?'closed':'open')+'">'+status+'</span></div><div class="fr-muted">'+(s.last&&!s.closed?'Actualizada: '+stampTime(s.last):s.closed?'No hay producción para esta tienda':'Sin envío manual registrado')+'</div><table class="fr-table"><thead><tr><th>Artículo</th><th>Unidades</th></tr></thead><tbody>'+(detail||'<tr><td colspan="2" class="fr-muted">Sin artículos</td></tr>')+'</tbody><tfoot><tr><td>Total tienda</td><td class="fr-mono">'+s.total+'</td></tr></tfoot></table></div></section>';
  }).join('');
  const phase=productionPhase(date,now,config,info.target);
  const cutoff=deliveryCutoff(date,config).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"});
  const phaseText={live:"En directo · hasta las "+cutoff,final:"Comanda cerrada · "+cutoff,closed_day:"Sin producción · festivo",future:"Próxima entrega · pendiente de apertura"}[phase];
  const phaseHint={live:"Las cantidades se actualizan con los cambios de las tiendas.",final:"Reparto de esta entrega. La vista automática lo mantiene hasta las 07:00.",closed_day:"Todas las tiendas están cerradas ese día.",future:"Se muestran las comandas fijas y los pedidos guardados disponibles."}[phase];
  const fingerprint=JSON.stringify([date,selDate,phase,phaseText,info.target,today,shops,catalog]);
  const current=$("fr-obrador-live");
  if(current&&current.dataset.fingerprint===fingerprint){
    const last=$("fr-production-updated");if(last)last.textContent="Actualizado: "+stampTime(Date.now())+" · cada 5 segundos";
    return;
  }
  // Do not disrupt a date picker the worker is editing.
  if(current&&document.activeElement?.id==="fr-production-date"&&current.dataset.date===date&&current.dataset.fingerprint!==fingerprint&&$("fr-production-date").value!==date)return;

  root().innerHTML='<div class="fr-shell fr-production" id="fr-obrador-live">'+topbar("Obrador · Producción")+'<section class="fr-ticket"><div class="fr-ticket-body">'+
   '<div class="fr-row-between"><div><h1 class="fr-h2">Comanda del día</h1><div class="fr-muted">Fecha de entrega: '+dateHuman(date)+'</div></div><span class="fr-stamp '+(phase==='live'?'open':'closed')+'">'+phaseText+'</span></div>'+
   '<div class="fr-date-controls"><label for="fr-production-date">Fecha de entrega</label><input id="fr-production-date" type="date" value="'+date+'" class="fr-num-input" onchange="FR.enterObrador(this.value)"><button class="fr-btn fr-btn-secondary" onclick="FR.enterObrador(\''+today+'\')">Hoy</button><button class="fr-btn fr-btn-secondary" onclick="FR.followObrador()">Reparto automático (hasta 07:00)</button><button class="fr-btn fr-btn-secondary" onclick="FR.enterObrador(\''+info.target+'\')">En edición por tiendas</button></div>'+
   (isDoubleDelivery(date)?'<div class="fr-double-notice" role="note"><strong>Comanda doble especial</strong> · El total incluye Diario + Extra automático.</div>':'')+
   '<p class="fr-muted">'+phaseHint+'</p><div class="fr-row-between"><div class="fr-muted" id="fr-production-updated" role="status">Actualizado: '+stampTime(Date.now())+' · cada 5 segundos</div><strong>'+grand+' unidades</strong></div><hr class="fr-divider">'+
   '<div class="fr-scroll"><table class="fr-table fr-consolidated"><thead><tr><th>Artículo</th>'+shops.map(s=>'<th class="fr-mono">'+esc(s.store)+'</th>').join('')+'<th class="fr-mono">Total</th></tr></thead><tbody>'+(rows||'<tr><td colspan="6" class="fr-muted">Sin artículos para esta fecha.</td></tr>')+'</tbody><tfoot><tr><td>Total unidades</td>'+shops.map(s=>'<td class="fr-mono">'+s.total+'</td>').join('')+'<td class="fr-mono">'+grand+'</td></tr></tfoot></table></div></div></section>'+
   '<h2 class="fr-h2">Desglose por tienda</h2><div class="fr-store-summaries">'+cards+'</div></div>';
  const panel=$("fr-obrador-live");panel.dataset.fingerprint=fingerprint;panel.dataset.date=date;
}

/* ---------- administración ---------- */
async function renderAdmin(){
  if(access?.role!=='admin')return toast('Acceso no autorizado');
  const tabs=[["catalog","Catálogo"],["standing","Comandas fijas"],["holidays","Festivos"],["returns","Abonos"],["closing","Cierre mensual"],["history","Histórico"],["access","Accesos"],["config","Configuración"]];
  root().innerHTML='<div class="fr-shell">'+topbar("Administración")+'<div class="fr-tabs">'+tabs.map(t=>'<div class="fr-tab '+(adminTab===t[0]?'active':'')+'" onclick="FR.setAdminTab(\''+t[0]+'\')">'+t[1]+'</div>').join("")+'</div><div id="fr-admin-panel"></div></div>';
  if(adminTab==="catalog") renderAdminCatalog();
  else if(adminTab==="standing") await renderAdminStanding();
  else if(adminTab==="holidays") renderAdminHolidays();
  else if(adminTab==="returns") await renderAdminReturns();
  else if(adminTab==="closing") await renderAdminClosing();
  else if(adminTab==="history") await renderAdminHistory();
  else if(adminTab==="access") await renderAccessAccounts("fr-admin-panel");
  else renderAdminConfig();
}

async function accessCall(body){
  const {data,error}=await client.functions.invoke('comandas-access',{body});
  if(error){
    let message='No se pudo completar la operación. Verifica que el servicio de accesos está activo.';
    try{const response=await error.context?.clone().json();if(typeof response?.error==='string')message=response.error;}catch{}
    throw new Error(message);
  }
  return data;
}
async function renderAccessAccounts(target){
  if(access?.role!=='admin'||!$(target))return;
  const container=$(target);
  container.innerHTML='<section class="fr-ticket"><div class="fr-ticket-body"><h2 class="fr-h2">Accesos de Comandas</h2><p class="fr-muted">Crea o cambia la contraseña de cada tienda y del Obrador. Las contraseñas existentes no se pueden consultar.</p><p role="status">Comprobando cuentas…</p></div></section>';
  try{
    const data=await accessCall({action:'list'});
    if(access?.role!=='admin'||$(target)!==container)return;
    const accounts=Array.isArray(data?.accounts)?data.accounts:[];
    container.innerHTML='<section class="fr-ticket"><div class="fr-ticket-body"><h2 class="fr-h2">Accesos de Comandas</h2><p class="fr-muted">Solo afecta a Comandas; no modifica los PIN de compras.</p><div class="fr-scroll"><table class="fr-table"><thead><tr><th>Acceso</th><th>Estado</th></tr></thead><tbody>'+managedAccounts.map(a=>{const status=accounts.find(r=>r.id===a.id)?.status;return '<tr><td>'+esc(a.label)+'</td><td>'+({pending:'Sin configurar',configured:'Activo',conflict:'Revisar permiso'}[status]||'No disponible')+'</td></tr>';}).join('')+'</tbody></table></div><hr class="fr-divider"><form id="fr-access-form"><div class="fr-field"><label for="fr-access-account">Acceso</label><select id="fr-access-account" required><option value="">Selecciona</option>'+managedAccounts.filter(a=>accounts.some(r=>r.id===a.id&&(r.status==='pending'||r.status==='configured'))).map(a=>'<option value="'+a.id+'">'+esc(a.label)+'</option>').join('')+'</select></div><div class="fr-field"><label for="fr-access-password">Nueva contraseña</label><input id="fr-access-password" type="password" autocomplete="new-password" minlength="12" maxlength="72" required></div><div class="fr-field"><label for="fr-access-repeat">Repetir contraseña</label><input id="fr-access-repeat" type="password" autocomplete="new-password" required></div><p class="fr-muted">Al menos 12 caracteres, con letras y números. Comunícala por un canal privado. Las sesiones antiguas pueden permanecer válidas hasta la caducidad de su token.</p><button class="fr-btn fr-btn-primary fr-btn-block">Crear o cambiar contraseña</button><p id="fr-access-status" role="alert"></p></form></div></section>';
    $('fr-access-form').addEventListener('submit',async e=>{
      e.preventDefault();const button=e.target.querySelector('button'),password=$('fr-access-password').value,repeat=$('fr-access-repeat').value,identity=$('fr-access-account').value,status=$('fr-access-status');
      if(!validPassword(password)||password!==repeat){status.textContent='Verifica la contraseña y su repetición.';return;}
      if(!identity||!confirm('¿Confirmas crear o cambiar la contraseña de este acceso de Comandas?'))return;
      button.disabled=true;$('fr-access-password').value='';$('fr-access-repeat').value='';status.textContent='Guardando…';
      try{await accessCall({action:'setPassword',account:identity,password});toast('Acceso actualizado');await renderAccessAccounts(target);}
      catch(error){status.textContent=error.message;button.disabled=false;}
    });
  }catch(error){if($(target)===container){container.innerHTML='<section class="fr-ticket"><div class="fr-ticket-body"><h2 class="fr-h2">Accesos</h2><p role="alert">'+esc(error.message)+'</p></div></section>';}}
}

function renderAdminCatalog(){
  $("fr-admin-panel").innerHTML='<div class="fr-ticket"><div class="fr-ticket-body"><div class="fr-h2">Catálogo de productos</div><div class="fr-muted">Los 31 productos y su orden son fijos en todas las tiendas. Solo puedes actualizar el precio base y el IVA.</div><div class="fr-scroll"><table class="fr-table" id="fr-catalog-table"><thead><tr><th>Nombre</th><th>Precio €</th><th>IVA %</th></tr></thead><tbody>'+
   state.catalog.map(p=>'<tr data-pid="'+p.id+'"><td class="fr-pname">'+esc(p.name)+'</td><td><input aria-label="Precio '+esc(p.name)+'" class="fr-num-input" type="number" min="0" step="0.01" value="'+p.price+'" data-role="price"/></td><td><input aria-label="IVA '+esc(p.name)+'" class="fr-num-input" type="number" min="0" step="1" value="'+p.iva+'" data-role="iva"/></td></tr>').join("")+
   '</tbody></table></div><button class="fr-btn fr-btn-primary fr-btn-block" style="margin-top:10px;" onclick="FR.saveCatalog()">Guardar precios</button></div></div>';
}
async function saveCatalog(){
  if(access?.role!=="admin")return;
  try{
    const rows=new Map(qsa("#fr-catalog-table tbody tr").map(tr=>[tr.dataset.pid,tr]));
    const edited=cleanCatalog(state.catalog.map(p=>{
      const row=rows.get(p.id);
      if(!row)throw new Error("Falta un artículo");
      const price=row.querySelector('[data-role="price"]').value, iva=row.querySelector('[data-role="iva"]').value;
      if(price===""||iva===""||!Number.isFinite(Number(price))||!Number.isFinite(Number(iva))||Number(price)<0||Number(iva)<0)throw new Error("Precio o IVA incorrecto");
      return {...p,price:Number(price),iva:Number(iva)};
    }));
    if(await sSet("catalog",edited)){state.catalog=edited;toast("Precios guardados ✓");}
    else toast("No se guardaron los precios. Recarga antes de reintentar.");
  }catch(e){toast(e.message||"Precio o IVA incorrecto");}
}

let stSel=null;
async function renderAdminStanding(){
  const info=getTargetOrderDate();
  if(!stSel) stSel={store:STORES[0],type:"wd",from:info.target};
  const versions=await loadStanding(stSel.store);
  const v=pickVersion(versions,stSel.from), prof=(v&&v[stSel.type])||{};
  $("fr-admin-panel").innerHTML='<div class="fr-ticket"><div class="fr-ticket-body"><div class="fr-h2">Comandas fijas</div><div class="fr-muted">Cantidad base que se repite cada día. Los cambios valen desde la fecha indicada; los días anteriores no se tocan.</div>'+
   '<div class="fr-inline" style="margin-top:10px;"><div class="fr-field"><label>Tienda</label><select id="fr-st-store">'+STORES.map(s=>'<option '+(s===stSel.store?'selected':'')+'>'+s+'</option>').join("")+'</select></div>'+
   '<div class="fr-field"><label>Tipo</label><select id="fr-st-type"><option value="wd" '+(stSel.type==="wd"?"selected":"")+'>Lunes a viernes</option><option value="we" '+(stSel.type==="we"?"selected":"")+'>Fin de semana</option></select></div></div>'+
   '<div class="fr-field" style="max-width:240px;"><label>Válida desde</label><input type="date" id="fr-st-from" value="'+stSel.from+'"/></div><button class="fr-btn fr-btn-secondary" onclick="FR.loadStandingFor()">Cargar</button><hr class="fr-divider"/>'+
   '<table class="fr-table" id="fr-st-table"><thead><tr><th>Artículo</th><th style="text-align:center;">Unidades</th></tr></thead><tbody>'+
   state.catalog.map(p=>'<tr data-pid="'+p.id+'"><td class="fr-pname">'+esc(p.name)+'</td><td style="text-align:center;"><input class="fr-num-input" type="number" min="0" value="'+(Number(prof[p.id])||0)+'"/></td></tr>').join("")+
   '</tbody></table><button class="fr-btn fr-btn-primary fr-btn-block" style="margin-top:10px;" onclick="FR.saveStandingAdmin()">Guardar comanda fija</button></div></div>';
}
function loadStandingFor(){ stSel={store:$("fr-st-store").value,type:$("fr-st-type").value,from:$("fr-st-from").value||fmtDate(new Date())}; renderAdminStanding(); }
async function saveStandingAdmin(){
  stSel={store:$("fr-st-store").value,type:$("fr-st-type").value,from:$("fr-st-from").value}; if(!stSel.from) return toast("Indica la fecha");
  const prof={}; qsa("#fr-st-table tbody tr").forEach(tr=>{prof[tr.dataset.pid]=num(tr.querySelector("input").value);});
  try{ const vs=await loadStanding(stSel.store); toast((await sSet(K.standing(stSel.store),withProfileChange(vs,stSel.from,stSel.type,prof)))?"Comanda fija guardada ✓":"Error al guardar"); }
  catch(e){ toast("Error al guardar"); }
}

function renderAdminHolidays(){
  const hs=(state.config.holidays||[]).slice().sort((a,b)=>a.date<b.date?-1:1);
  $("fr-admin-panel").innerHTML='<div class="fr-ticket"><div class="fr-ticket-body"><div class="fr-h2">Festivos y cierres</div><div class="fr-muted">Todas las tiendas cierran el 1 de enero y el 25 de diciembre (automático). Font Pólvora cierra además todos los domingos y los festivos de esta lista. Un día cerrado no cuenta comanda ni se factura.</div>'+
   '<div class="fr-inline" style="margin-top:12px;"><div class="fr-field"><label>Fecha</label><input type="date" id="fr-h-date"/></div><div class="fr-field"><label>Nombre</label><input type="text" id="fr-h-name" placeholder="Festivo local…"/></div></div>'+
   '<button class="fr-btn fr-btn-secondary" onclick="FR.addHoliday()">+ Añadir festivo</button> <button class="fr-btn fr-btn-secondary" onclick="FR.addHolidays2027()">Cargar festivos 2027 (Girona)</button>'+
   '<div class="fr-muted" style="margin-top:6px;">La carga incluye festivos nacionales, de Cataluña y los dos locales de Girona. Comprueba que coincida con tu calendario oficial.</div><hr class="fr-divider"/>'+
   (hs.length?hs.map(h=>'<div class="fr-row-between" style="padding:6px 0;border-bottom:1px solid var(--line);"><span>'+h.date+' · '+esc(h.name||"")+'</span><button class="fr-link" onclick="FR.removeHoliday(\''+h.date+'\')">quitar</button></div>').join(""):'<div class="fr-muted">Aún no hay festivos cargados.</div>')+'</div></div>';
}
async function persistConfig(msg){ toast((await sSet("config",state.config))?msg:"Error al guardar"); }
async function addHoliday(){ const d=$("fr-h-date").value; if(!d) return toast("Indica la fecha"); const hs=state.config.holidays||[]; if(!hs.some(h=>h.date===d)) hs.push({date:d,name:$("fr-h-name").value}); state.config.holidays=hs; await persistConfig("Festivo añadido ✓"); renderAdminHolidays(); }
async function addHolidays2027(){ const hs=state.config.holidays||[]; HOLIDAYS_2027.forEach(h=>{ if(!hs.some(x=>x.date===h[0])) hs.push({date:h[0],name:h[1]}); }); state.config.holidays=hs; await persistConfig("Festivos 2027 cargados ✓"); renderAdminHolidays(); }
async function removeHoliday(d){ state.config.holidays=(state.config.holidays||[]).filter(h=>h.date!==d); await persistConfig("Festivo quitado ✓"); renderAdminHolidays(); }

let retSel=null;
async function renderAdminReturns(){
  if(!retSel) retSel={store:STORES[0],date:fmtDate(new Date())};
  const month=await loadReturnsMonth(retSel.store,monthKeyOf(retSel.date)), rec=month[dayOf(retSel.date)]||null;
  $("fr-admin-panel").innerHTML='<div class="fr-ticket"><div class="fr-ticket-body"><div class="fr-h2">Abonos</div><div class="fr-muted">Las tiendas también los anotan desde su pestaña "Abonos".</div>'+
   '<div class="fr-inline" style="margin-top:10px;"><div class="fr-field"><label>Tienda</label><select id="fr-ret-store">'+STORES.map(s=>'<option '+(s===retSel.store?'selected':'')+'>'+s+'</option>').join("")+'</select></div><div class="fr-field"><label>Día de la entrega</label><input type="date" id="fr-ret-adate" value="'+retSel.date+'"/></div></div>'+
   '<button class="fr-btn fr-btn-secondary" onclick="FR.loadReturnsFor()">Cargar</button><hr class="fr-divider"/><table class="fr-table" id="fr-aret-table"><thead><tr><th>Artículo</th><th style="text-align:center;">No servido</th><th style="text-align:center;">Devuelto</th></tr></thead><tbody>'+
   state.catalog.map(p=>{const a=getAb(rec,p.id);return '<tr data-pid="'+p.id+'"><td class="fr-pname">'+esc(p.name)+'</td><td style="text-align:center;"><input class="fr-num-input" type="number" min="0" value="'+a.n+'" data-role="n"/></td><td style="text-align:center;"><input class="fr-num-input" type="number" min="0" value="'+a.r+'" data-role="r"/></td></tr>';}).join("")+
   '</tbody></table><button class="fr-btn fr-btn-primary fr-btn-block" style="margin-top:10px;" onclick="FR.saveReturnsAdmin()">Guardar abonos</button></div></div>';
}
function loadReturnsFor(){ retSel={store:$("fr-ret-store").value,date:$("fr-ret-adate").value||fmtDate(new Date())}; renderAdminReturns(); }
async function saveReturnsAdmin(){
  retSel={store:$("fr-ret-store").value,date:$("fr-ret-adate").value}; const rec={};
  qsa("#fr-aret-table tbody tr").forEach(tr=>{rec[tr.dataset.pid]={n:num(tr.querySelector('[data-role="n"]').value),r:num(tr.querySelector('[data-role="r"]').value)};}); rec._t=Date.now();
  try{ const mk=monthKeyOf(retSel.date), month=await loadReturnsMonth(retSel.store,mk); month[dayOf(retSel.date)]=rec; toast((await sSet(K.ret(retSel.store,mk),month))?"Abonos guardados ✓":"Error al guardar"); }
  catch(e){ toast("Error al guardar"); }
}

/* cierre mensual */
let closeSel=null;
async function monthUnits(stores, mkey, lastDay){
  const ordered={}, abon={}, per={};
  state.catalog.forEach(p=>{ordered[p.id]=0;abon[p.id]=0;});
  for(const s of stores){
    const om=await loadOrderMonth(s,mkey), rm=await loadReturnsMonth(s,mkey), vs=await loadStanding(s);
    const net={}; state.catalog.forEach(p=>net[p.id]=0);
    for(let d=1;d<=lastDay;d++){
      const ds=mkey+"-"+pad2(d), u=dayUnits(s,ds,om[d]||null,vs,holidays(),state.catalog);
      state.catalog.forEach(p=>{ const o=u[p.id]||0, ab=getAb(rm[d],p.id), a=Math.min(o,ab.n+ab.r); ordered[p.id]+=o; abon[p.id]+=a; net[p.id]+=o-a; });
    }
    per[s]=net;
  }
  return {ordered:ordered,abon:abon,per:per};
}
async function renderAdminClosing(){
  if(!closeSel) closeSel={store:"ALL",month:prevMonthKey(fmtDate(new Date()).slice(0,7))};
  $("fr-admin-panel").innerHTML='<div class="fr-ticket"><div class="fr-ticket-body"><div class="fr-h2">Cierre mensual</div><div class="fr-muted">Por defecto, el mes anterior: lo que toca liquidar con el Obrador.</div>'+
   '<div class="fr-inline" style="margin-top:10px;"><div class="fr-field"><label>Tienda</label><select id="fr-close-store"><option value="ALL" '+(closeSel.store==="ALL"?"selected":"")+'>Todas las tiendas</option>'+STORES.map(s=>'<option '+(s===closeSel.store?'selected':'')+'>'+s+'</option>').join("")+'</select></div><div class="fr-field"><label>Mes</label><input type="month" id="fr-close-month" value="'+closeSel.month+'"/></div></div>'+
   '<button class="fr-btn fr-btn-secondary" onclick="FR.computeClosing()">Calcular</button><div id="fr-closing-result" style="margin-top:14px;"></div></div></div>';
  await computeClosing();
}
function sumBilling(bills){
  const total={suma:0,discount:0,base:0,vat:0,total:0}, groups=new Map();
  for(const bill of bills){
    for(const k of Object.keys(total))total[k]+=Number(bill[k])||0;
    for(const v of bill.vatGroups||[]){const g=groups.get(v.rate)||{rate:v.rate,base:0,vat:0};g.base+=v.base;g.vat+=v.vat;groups.set(v.rate,g);}
  }
  return {...total,vatGroups:[...groups.values()].sort((a,b)=>a.rate-b.rate)};
}
function archivedClosing(a,stores){
  const ordered={},abon={},net={},bills={};
  a.catalog.forEach(p=>{ordered[p.id]=0;abon[p.id]=0;net[p.id]=0;});
  for(const store of stores){
    const st=a.stores[store];if(!st)continue;
    bills[store]=st.billing;
    a.catalog.forEach(p=>{ordered[p.id]+=st.ordered[p.id]||0;abon[p.id]+=st.abon[p.id]||0;net[p.id]+=st.net[p.id]||0;});
  }
  return {catalog:a.catalog,mu:{ordered,abon},net,bills,b:sumBilling(Object.values(bills)),d:a.discountPct,archived:true};
}
async function computeClosing(){
  const ss=$("fr-close-store"), ms=$("fr-close-month"); if(ss) closeSel.store=ss.value; if(ms&&ms.value) closeSel.month=ms.value;
  const el=$("fr-closing-result"); if(!el) return; el.innerHTML='<div class="fr-muted">Calculando…</div>';window._closing=null;
  const sel={...closeSel};
  try{
    const stores=sel.store==="ALL"?STORES:[sel.store], archive=await sGet("archive:"+sel.month);
    let result;
    if(archive){result=archivedClosing(archive,stores);}
    else {
      const [y,m]=sel.month.split("-").map(Number), dim=new Date(y,m,0).getDate(), now=new Date();
      const last=(now.getFullYear()===y&&now.getMonth()+1===m)?now.getDate():dim;
      const config=await sGet("config");if(!config)throw new Error("Sin configuración");
      state.config=config;
      const mu=await monthUnits(stores,sel.month,last), catalog=state.catalog, net={};
      catalog.forEach(p=>net[p.id]=mu.ordered[p.id]-mu.abon[p.id]);
      const d=config.discountPct, inc=!!config.pricesIncludeVat, excluded=config.excludedProducts;
      const bills=Object.fromEntries(stores.map(s=>[s,computeBilling(mu.per[s],catalog,d,inc,excluded)]));
      result={catalog,mu,net,bills,b:sumBilling(Object.values(bills)),d,archived:false};
    }
    if($("fr-closing-result")!==el||closeSel.store!==sel.store||closeSel.month!==sel.month)return;
    const {catalog,mu,net,bills,b,d,archived}=result;
    const rows=catalog.map(p=>'<tr><td class="fr-pname">'+esc(p.name)+'</td><td class="fr-mono">'+mu.ordered[p.id]+'</td><td class="fr-mono">'+(mu.abon[p.id]||0)+'</td><td class="fr-mono" style="font-weight:700;">'+net[p.id]+'</td><td class="fr-total-cell">'+money(p.price)+'</td><td class="fr-total-cell">'+money(net[p.id]*p.price)+'</td></tr>').join("");
    let perStore="";
    if(sel.store==="ALL"){
      perStore='<div class="fr-eyebrow" style="margin:14px 0 6px;">Por tienda</div><table class="fr-table"><thead><tr><th>Tienda</th><th style="text-align:right;">Base</th><th style="text-align:right;">IVA</th><th style="text-align:right;">Total</th></tr></thead><tbody>'+
       STORES.filter(s=>bills[s]).map(s=>{const bs=bills[s];return '<tr><td class="fr-pname">'+s+'</td><td class="fr-total-cell">'+money(bs.base)+'</td><td class="fr-total-cell">'+money(bs.vat)+'</td><td class="fr-total-cell">'+money(bs.total)+'</td></tr>';}).join("")+'</tbody></table>';
    }
    el.innerHTML='<div class="fr-eyebrow" style="margin-bottom:8px;">'+monthHuman(sel.month)+(archived?' · Archivado':'')+'</div><div class="fr-scroll"><table class="fr-table" id="fr-closing-table"><thead><tr><th>Artículo</th><th style="text-align:center;">Pedido</th><th style="text-align:center;">Abonos</th><th style="text-align:center;">Neto</th><th style="text-align:right;">Precio</th><th style="text-align:right;">Importe</th></tr></thead><tbody>'+(rows||'<tr><td colspan="6" class="fr-muted">Sin movimientos este mes.</td></tr>')+'</tbody></table></div>'+
     '<div class="fr-summary-grid"><div class="fr-summary-box"><div class="l">Suma para liquidación</div><div class="v">'+money(b.suma)+'</div></div><div class="fr-summary-box"><div class="l">Descuento '+d+'%</div><div class="v">-'+money(b.discount)+'</div></div><div class="fr-summary-box"><div class="l">Base imponible</div><div class="v">'+money(b.base)+'</div></div>'+
     b.vatGroups.map(g=>'<div class="fr-summary-box"><div class="l">IVA '+g.rate+'% (sobre '+money(g.base)+')</div><div class="v">'+money(g.vat)+'</div></div>').join("")+
     '<div class="fr-summary-box" style="grid-column:1/-1;background:var(--ink);color:var(--gold);"><div class="l" style="color:var(--gold);">Total a pagar al Obrador</div><div class="v" id="fr-pay-total">'+money(b.total)+'</div></div></div>'+perStore+
     '<button class="fr-btn fr-btn-secondary" style="margin-top:12px;" onclick="FR.exportClosingCSV()">Exportar CSV</button>';
    window._closing={...result,sel};
  }catch(e){ console.error(e); if($("fr-closing-result")===el)el.innerHTML='<div class="fr-muted">No se pudo calcular. Reintenta.</div>'; }
}
function exportClosingCSV(){
  const c=window._closing; if(!c||access?.role!=="admin") return;
  let csv="Articulo;Pedido;Abonos;Neto;Precio;Importe\n";
  c.catalog.forEach(p=>{ csv+=[p.name,c.mu.ordered[p.id],c.mu.abon[p.id],c.net[p.id],p.price,(c.net[p.id]*p.price).toFixed(2)].join(";")+"\n"; });
  csv+=";;;;SUMA PARA LIQUIDACIÓN;"+c.b.suma.toFixed(2)+"\n;;;;DESCUENTO;-"+c.b.discount.toFixed(2)+"\n;;;;BASE;"+c.b.base.toFixed(2)+"\n";
  c.b.vatGroups.forEach(g=>{csv+=";;;;IVA "+g.rate+"%;"+g.vat.toFixed(2)+"\n";}); csv+=";;;;TOTAL A PAGAR;"+c.b.total.toFixed(2)+"\n";
  download("cierre_"+c.sel.store+"_"+c.sel.month+".csv",csv,"text/csv;charset=utf-8;");
}
function download(name,content,type){ const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([content],{type:type})); a.download=name; a.click(); }

function renderAdminConfig(){
  const c=state.config;
  $("fr-admin-panel").innerHTML='<div class="fr-ticket"><div class="fr-ticket-body"><div class="fr-h2">Configuración</div>'+
   '<div class="fr-inline"><div class="fr-field"><label>Hora de cierre</label><input type="number" id="fr-cfg-h" min="0" max="23" value="'+c.cutoffHour+'"/></div><div class="fr-field"><label>Minuto</label><input type="number" id="fr-cfg-m" min="0" max="59" value="'+c.cutoffMinute+'"/></div></div>'+
   '<div class="fr-field"><label>Descuento de facturación (%)</label><input type="number" id="fr-cfg-d" value="'+c.discountPct+'"/></div>'+
   '<div class="fr-field"><label>Los precios del catálogo…</label><select id="fr-cfg-vat"><option value="no" '+(c.pricesIncludeVat?"":"selected")+'>NO incluyen IVA (se suma aparte)</option><option value="si" '+(c.pricesIncludeVat?"selected":"")+'>YA incluyen IVA</option></select></div>'+
   '<hr class="fr-divider"/><div class="fr-h2">Productos excluidos de la liquidación</div><p class="fr-muted">Marca los artículos que no deben sumarse al pago del Obrador. Se conservan las cantidades, precios e importes individuales. La selección se aplica a los meses sin archivar hasta que vuelvas a cambiarla.</p>'+
   '<div class="fr-field"><label for="fr-exclusion-search">Buscar producto</label><input id="fr-exclusion-search" type="search" placeholder="Buscar por nombre…" autocomplete="off"/></div>'+
   '<div class="fr-muted" id="fr-exclusion-count" aria-live="polite"></div><div class="fr-exclusion-list">'+state.catalog.map(p=>'<label class="fr-exclusion-row"><input type="checkbox" value="'+p.id+'" '+((c.excludedProducts||[]).includes(p.id)?'checked':'')+'/><span>'+esc(p.name)+'</span></label>').join("")+'</div>'+
   '<button class="fr-btn fr-btn-primary fr-btn-block" style="margin-top:12px;" onclick="FR.saveConfig()">Guardar configuración</button>'+
   '<hr class="fr-divider"/><div class="fr-h2">Copia de seguridad</div><div class="fr-muted">Descarga todos los datos (catálogo, comandas fijas, pedidos y abonos) en un archivo.</div><button class="fr-btn fr-btn-secondary" style="margin-top:8px;" onclick="FR.backupAll()">Descargar copia (JSON)</button></div></div>';
  const items=qsa(".fr-exclusion-row"), count=$("fr-exclusion-count");
  function updateCount(){const n=items.filter(item=>item.querySelector("input").checked).length;count.textContent=n+" productos seleccionados";}
  items.forEach(item=>item.querySelector("input").addEventListener("change",updateCount));
  $("fr-exclusion-search").addEventListener("input",e=>{const q=e.target.value.toLocaleLowerCase("es").trim();items.forEach(item=>item.hidden=!item.textContent.toLocaleLowerCase("es").includes(q));});
  updateCount();
}
async function saveConfig(){
  if(access?.role!=="admin")return;
  const c=cleanConfig({...state.config,cutoffHour:$("fr-cfg-h").value,cutoffMinute:$("fr-cfg-m").value,discountPct:$("fr-cfg-d").value,pricesIncludeVat:$("fr-cfg-vat").value==="si",
    excludedProducts:qsa(".fr-exclusion-row input:checked").map(input=>input.value)});
  if(await sSet("config",c)){state.config=c;toast("Configuración guardada ✓");}
  else toast("No se guardó la configuración. Recarga antes de reintentar.");
}
async function backupAll(){
  try{
    const out={exported:new Date().toISOString(),data:{}};
    out.data.catalog=state.catalog; out.data.config=state.config;
    for(const pre of ["standing:","order:","returns:","archive:"]){
      const keys=await backend.list(pre);
      for(const k of keys){ out.data[k]=await sGet(k); }
    }
    download("copia_fornroca_"+fmtDate(new Date())+".json",JSON.stringify(out,null,1),"application/json");
  }catch(e){ toast("No se pudo crear la copia"); }
}


/* ---------- histórico mensual (archivo) ---------- */
function sumv(o){return Object.keys(o||{}).reduce((a,k)=>a+(Number(o[k])||0),0);}
async function buildArchive(mk){
  const parts=mk.split("-").map(Number), dim=new Date(parts[0],parts[1],0).getDate();
  const stores={}, daily={}, prodTot={};
  state.catalog.forEach(p=>prodTot[p.id]={ordered:0,abon:0,net:0});
  for(const s of STORES){
    const om=await loadOrderMonth(s,mk), rm=await loadReturnsMonth(s,mk), vs=await loadStanding(s);
    const ord={}, ab={}, net={}, dd={};
    state.catalog.forEach(p=>{ord[p.id]=0;ab[p.id]=0;});
    for(let d=1; d<=dim; d++){
      const ds=mk+"-"+pad2(d), u=dayUnits(s,ds,om[d]||null,vs,holidays(),state.catalog);
      dd[pad2(d)]=Object.keys(u).reduce((a,k)=>a+u[k],0);
      state.catalog.forEach(p=>{ const o=u[p.id]||0, x=getAb(rm[d],p.id); ord[p.id]+=o; ab[p.id]+=Math.min(o,x.n+x.r); });
    }
    state.catalog.forEach(p=>{ net[p.id]=ord[p.id]-ab[p.id]; prodTot[p.id].ordered+=ord[p.id]; prodTot[p.id].abon+=ab[p.id]; prodTot[p.id].net+=net[p.id]; });
    stores[s]={ordered:ord,abon:ab,net:net,billing:computeBilling(net,state.catalog,state.config.discountPct,!!state.config.pricesIncludeVat,state.config.excludedProducts)};
    daily[s]=dd;
  }
  const tot={suma:0,discount:0,base:0,vat:0,total:0};
  STORES.forEach(s=>{ const b=stores[s].billing; Object.keys(tot).forEach(k=>tot[k]+=b[k]); });
  return {month:mk, createdAt:new Date().toISOString(), catalog:state.catalog, stores:stores, daily:daily, products:prodTot, totals:tot, discountPct:state.config.discountPct, excludedProducts:[...(state.config.excludedProducts||[])]};
}
async function hasOrdersFor(mk){
  for(const s of STORES){ if(Object.keys(await loadOrderMonth(s,mk)).length) return true; }
  return false;
}
async function autoArchive(){
  const prev=prevMonthKey(fmtDate(new Date()).slice(0,7));
  if(await sGet("archive:"+prev)) return;
  if(!(await hasOrdersFor(prev))) return;
  await sSet("archive:"+prev, await buildArchive(prev));
}
let histSel=null;
async function renderAdminHistory(){
  const keys=(await backend.list("archive:")).sort().reverse();
  const def=prevMonthKey(fmtDate(new Date()).slice(0,7));
  const list=keys.length?keys.map(k=>{const mk=k.slice(8);return '<div class="fr-row-between" style="padding:8px 0;border-bottom:1px solid var(--line);"><span style="text-transform:capitalize;">'+monthHuman(mk)+'</span><button class="fr-tab" onclick="FR.viewArchive(\''+mk+'\')">Ver</button></div>';}).join(""):'<div class="fr-muted">Todavía no hay meses archivados.</div>';
  $("fr-admin-panel").innerHTML='<div class="fr-ticket"><div class="fr-ticket-body"><div class="fr-h2">Histórico mensual</div><div class="fr-muted">Cada mes se guarda solo al cambiar de mes: comandas por día y tienda, abonos y el total a pagar al Obrador.</div>'+
   '<div class="fr-inline" style="margin-top:10px;"><div class="fr-field"><label>Mes</label><input type="month" id="fr-arch-month" value="'+def+'"/></div></div><button class="fr-btn fr-btn-secondary" onclick="FR.archiveSelected()">Archivar este mes</button><hr class="fr-divider"/>'+list+'</div></div><div id="fr-arch-detail"></div>';
  if(!histSel && keys.length) histSel=keys[0].slice(8);
  if(histSel) await renderArchiveDetail(histSel);
}
async function archiveSelected(){
  const mk=$("fr-arch-month").value; if(!mk) return toast("Indica el mes");
  if(mk>=fmtDate(new Date()).slice(0,7))return toast("Espera a que termine el mes.");
  if(await sGet("archive:"+mk))return toast("Este mes ya está archivado.");
  if(!(await sSet("archive:"+mk, await buildArchive(mk))))return toast("No se pudo archivar");
  toast("Mes archivado ✓"); histSel=mk; renderAdminHistory();
}
async function renderArchiveDetail(mk){
  histSel=mk;
  const a=await sGet("archive:"+mk), el=$("fr-arch-detail"); if(!el) return;
  if(!a){ el.innerHTML='<div class="fr-muted">No hay archivo para ese mes.</div>'; return; }
  window._arch=a;
  const rows=STORES.map(s=>{const st=a.stores[s]; if(!st) return ""; const b=st.billing;
    return '<tr><td class="fr-pname">'+s+'</td><td class="fr-mono">'+sumv(st.ordered)+'</td><td class="fr-mono">'+sumv(st.abon)+'</td><td class="fr-total-cell">'+money(b.base)+'</td><td class="fr-total-cell">'+money(b.vat)+'</td><td class="fr-total-cell" style="font-weight:700;">'+money(b.total)+'</td></tr>';}).join("");
  const days=[]; const dim=Object.keys(a.daily[STORES[0]]||{}).length;
  for(let d=1; d<=dim; d++){ const k=pad2(d); days.push('<tr><td class="fr-mono">'+k+'</td>'+STORES.map(s=>'<td class="fr-mono">'+((a.daily[s]||{})[k]||"–")+'</td>').join("")+'</tr>'); }
  const prods=a.catalog.map(p=>{const q=a.products[p.id]||{ordered:0,abon:0,net:0};return '<tr><td class="fr-pname">'+esc(p.name)+'</td><td class="fr-mono">'+q.ordered+'</td><td class="fr-mono">'+q.abon+'</td><td class="fr-mono" style="font-weight:700;">'+q.net+'</td></tr>';}).join("");
  const T=a.totals;
  el.innerHTML='<div class="fr-ticket"><div class="fr-ticket-body"><div class="fr-eyebrow">'+monthHuman(mk)+' · cierre a '+(a.discountPct)+'% de descuento</div>'+
   '<div class="fr-scroll"><table class="fr-table"><thead><tr><th>Tienda</th><th style="text-align:center;">Pedido</th><th style="text-align:center;">Abonos</th><th style="text-align:right;">Base</th><th style="text-align:right;">IVA</th><th style="text-align:right;">Total</th></tr></thead><tbody>'+rows+'</tbody>'+
   '<tfoot><tr><td>Total a pagar al Obrador</td><td></td><td></td><td class="fr-total-cell">'+money(T.base)+'</td><td class="fr-total-cell">'+money(T.vat)+'</td><td class="fr-total-cell">'+money(T.total)+'</td></tr></tfoot></table></div>'+
   '<div class="fr-h2" style="margin-top:18px;">Por producto</div><div class="fr-scroll"><table class="fr-table"><thead><tr><th>Artículo</th><th style="text-align:center;">Pedido</th><th style="text-align:center;">Abonos</th><th style="text-align:center;">Neto</th></tr></thead><tbody>'+prods+'</tbody></table></div>'+
   '<div class="fr-h2" style="margin-top:18px;">Pedidos por día (unidades)</div><div class="fr-scroll"><table class="fr-table"><thead><tr><th>Día</th>'+STORES.map(s=>'<th style="text-align:center;">'+s.split(" ")[0]+'</th>').join("")+'</tr></thead><tbody>'+days.join("")+'</tbody></table></div>'+
   '<button class="fr-btn fr-btn-secondary" style="margin-top:12px;" onclick="FR.exportArchiveCSV()">Exportar CSV</button></div></div>';
}
function exportArchiveCSV(){
  const a=window._arch; if(!a||access?.role!=="admin") return;
  let csv="Tienda;Pedido;Abonos;Base;IVA;Total\n";
  STORES.forEach(s=>{const st=a.stores[s]; if(st) csv+=[s,sumv(st.ordered),sumv(st.abon),st.billing.base.toFixed(2),st.billing.vat.toFixed(2),st.billing.total.toFixed(2)].join(";")+"\n";});
  csv+=";;;"+"BASE;"+a.totals.base.toFixed(2)+"\n;;;IVA;"+a.totals.vat.toFixed(2)+"\n;;;TOTAL A PAGAR;"+a.totals.total.toFixed(2)+"\n";
  csv+="\nArticulo;Pedido;Abonos;Neto\n"; for(const p of a.catalog){const q=a.products[p.id]||{ordered:0,abon:0,net:0};csv+=[p.name,q.ordered,q.abon,q.net].join(";")+"\n";}
  download("historico_"+a.month+".csv",csv,"text/csv;charset=utf-8;");
}

/* ---------- router ---------- */
async function render(){
  try{
    if(!allowed(state.role)) return;
    if(state.role.type==="store") await renderStore(state.role.name);
    else if(state.role.type==="obrador") await renderObrador();
    else if(state.role.type==="admin") await renderAdmin();
  }catch(e){ renderError(e); }
}
window.addEventListener("hashchange",()=>{
  const r=hashRoute();
  if(!access||!state.config){const selector=$("fr-account");if(selector)selector.value=accountForRoute(r)?.id||"";return;} if(dirty())return toast("Hay cambios pendientes. No se ha cambiado de pantalla.");ordCtx=null;retCtx=null; if(allowed(r)){state.role=r;render();} else {state.role=defaultRoute();render();if(r)toast("Acceso no autorizado");}
});
async function refreshObrador(){
  if(obradorPollBusy||!allowed(state.role)||state.role.type!=="obrador")return;
  obradorPollBusy=true;
  try{await renderObrador();}catch(e){const last=$("fr-production-updated");if(last)last.textContent="Sin conexión · se mantienen las últimas cantidades verificadas";console.error(e);}
  finally{obradorPollBusy=false;}
}
setInterval(()=>{void refreshObrador();void advanceShopOrder();},5000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden){void refreshObrador();void advanceShopOrder();}});
setInterval(async()=>{ /* sincroniza lo que cambian las otras personas de la misma tienda */
  if(saving||!allowed(state.role)||state.role.type!=="store"||storeTab!=="order"||!ordCtx||Object.keys(ordCtx.dirty).length||document.activeElement&&document.activeElement.tagName==="INPUT") return;
  try{ const ctx=ordCtx, month=await loadOrderMonth(ctx.store,monthKeyOf(ctx.target)), versions=await loadStanding(ctx.store), rec=month[dayOf(ctx.target)]||null, prof=getProfile(versions,ctx.target);
    if(ordCtx!==ctx||Object.keys(ctx.dirty).length||!shopOrderOpen()) return;
    qsa("#fr-order-table tbody tr").forEach(tr=>{ const l=resolveDayLine(rec,prof,tr.dataset.pid,ctx.target); tr.querySelector('[data-role="c"]').value=l.c; tr.querySelector('[data-role="e"]').value=l.e; });
    qsa("#fr-order-table input[data-role]").forEach(i=>{i.dataset.lastAccepted=i.value;syncShopQuantity(i);}); recalcOrderTotals(); const lm=$("fr-last-mod"); if(lm&&rec&&rec._t) lm.textContent="Última modificación: "+stampTime(rec._t);
  }catch(e){}
},30000);

window.FR={
  enterStore:n=>{storeTab="order";setRoute({type:"store",name:n});},
  enterObrador:d=>{ if(!allowed({type:"obrador"}))return; if(d&&/^\d{4}-\d{2}-\d{2}$/.test(d)){obradorDate=d;state.role={type:"obrador"};renderObrador().catch(renderError);} else {obradorDate=null;setRoute({type:"obrador"});} },
  followObrador:()=>{if(!allowed({type:"obrador"}))return;obradorDate=null;renderObrador().catch(renderError);},
  enterAdmin:()=>setRoute({type:"admin"}),
  goHome:logout, initializeSeed,
  reload:()=>location.reload(),
  viewArchive:mk=>{histSel=mk;renderArchiveDetail(mk);},
  archiveSelected:archiveSelected, exportArchiveCSV:exportArchiveCSV,
  copyLink:copyLink,
  setStoreTab:(s,t)=>{if(!allowed({type:"store",name:s}))return;if(dirty())return toast("Espera a que se guarden los cambios.");ordCtx=null;retCtx=null;storeTab=t;renderStore(s).catch(renderError);},
  setAdminTab:t=>{adminTab=t;renderAdmin().catch(renderError);},
  saveCatalog:saveCatalog, saveConfig:saveConfig,
  loadStandingFor:loadStandingFor, saveStandingAdmin:saveStandingAdmin,
  addHoliday:addHoliday, addHolidays2027:addHolidays2027, removeHoliday:removeHoliday,
  loadReturnsFor:loadReturnsFor, saveReturnsAdmin:saveReturnsAdmin,
  computeClosing:computeClosing, exportClosingCSV:exportClosingCSV, backupAll:backupAll
};
if(client)client.auth.onAuthStateChange((event)=>{if(event==="SIGNED_OUT")login();});
init();
})();
