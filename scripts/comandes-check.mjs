import { readFileSync } from 'node:fs';
import { createAccessStorage, SESSION_KEY } from '../comandes/session-storage.js';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { ACCOUNTS, accountForRoute, managedAccounts, validPassword } from '../supabase/functions/_shared/comandas-accounts.js';
// Exercise actual business and role routing code without starting an external backend.
let source=readFileSync(new URL('../comandes/main.js',import.meta.url),'utf8').replace(/^\s*import .*?;\n/gm,'');
source=source.replace(/if\(client\)client\.auth\.onAuthStateChange[\s\S]*?\ninit\(\);/, `globalThis.test={allowed,hashRoute,defaultRoute,cleanValue,computeBilling,historyDates,historyDay,archivedClosing,sumBilling,dayUnits,dailyProduction,productionDate,productionPhase,isDoubleDelivery,resolveDayLine,STORES,withProfileChange, getProfile, setAccess:a=>access=a,login};`);
const window={addEventListener(){}};
const loginElements={'fr-root':{},'fr-auth-status':{},'fr-login':{addEventListener(){}}};
const sandbox={ACCOUNTS,accountForRoute,managedAccounts,validPassword,window,location:{hash:''},client:null,accessStorage:{canRemember:true},document:{getElementById:id=>loginElements[id],addEventListener(){}},setInterval(){},clearTimeout(){},console};
vm.runInNewContext(source,sandbox);const t=sandbox.test;
for(const name of t.STORES){t.setAccess({role:'store',store:name});sandbox.location.hash='#tienda/'+encodeURIComponent(name);assert.equal(t.hashRoute().name,name);assert(t.allowed(t.hashRoute()));assert(!t.allowed({type:'admin'}));assert(!t.allowed({type:'obrador'}));for(const other of t.STORES)if(other!==name)assert(!t.allowed({type:'store',name:other}));}
t.setAccess({role:'obrador'});sandbox.location.hash='#obrador';assert(t.allowed(t.hashRoute()));assert(!t.allowed({type:'admin'}));assert(!t.allowed({type:'store',name:'Montilivi'}));
t.setAccess({role:'admin'});sandbox.location.hash='#admin';assert(t.allowed(t.hashRoute()));t.setAccess(null);assert(!t.allowed(t.hashRoute()));sandbox.location.hash='#tienda/%';assert.equal(t.hashRoute(),null);
let v=t.cleanValue('order:Montilivi:2027-01',{'1':{p1:{c:'<script>',e:3},'<bad>':{c:5}}});assert.equal(v['1'].p1.c,0);assert.equal(v['1'].p1.e,3);assert.equal(v['1']['<bad>'],undefined);
assert.throws(()=>t.cleanValue('catalog',[{id:'p1\" onclick=\"bad',name:'A',price:1,iva:4}]));
const catalog=[{id:'p1',name:'Synthetic',price:1.04,iva:4}];let billing=t.computeBilling({p1:10},catalog,0,true);assert(Math.abs(billing.base-10)<1e-8);assert(Math.abs(billing.vat-.4)<1e-8);
const standing=[{from:'2027-01-02',wd:{p1:10},we:{p1:10}}];assert.equal(t.getProfile(standing,'2026-12-31').p1,undefined);assert.equal(t.dayUnits('Montilivi','2027-01-01',null,standing,[],catalog).p1,0);assert.equal(t.dayUnits('Montilivi','2027-01-02',null,standing,[],catalog).p1,10);
const manifest=JSON.parse(readFileSync(new URL('../public/comandes/manifest.webmanifest',import.meta.url)));assert.equal(manifest.start_url,'/comandes/');for(const icon of manifest.icons){let png=readFileSync(new URL('../public/comandes/'+icon.src,import.meta.url));let [w,h]=icon.sizes.split('x').map(Number);assert.equal(png.readUInt32BE(16),w);assert.equal(png.readUInt32BE(20),h);}
assert(!/adminPassword|OLD_PASSWORDS|SEED_STANDING/.test(source));console.log('PASS: 6 routes, forbidden routes, unauthenticated access, malformed hash, data sanitization, VAT, closed days, seed dates, manifest and icon dimensions. No production calls.');

// The consolidated product total equals all four separate shop totals, including fixed orders/extras and closed shops.
const orders={'Montilivi':{p1:{c:5,e:3},_t:123},'Cangibert':{p1:{c:2,e:0},_t:456}};
const versions=Object.fromEntries(t.STORES.map(s=>[s,[{from:'2027-01-02',wd:{p1:4},we:{p1:4}}]]));
const summary=t.dailyProduction('2027-01-03',orders,versions,[],catalog); // Sunday, Font closed
assert.equal(summary.shops.length,4);assert.equal(summary.shops[0].total,8);assert.equal(summary.shops[1].total,2);
assert.equal(summary.shops[2].total,4);assert.equal(summary.shops[2].submitted,false);assert.equal(summary.shops[3].closed,true);assert.equal(summary.shops[3].total,0);
assert.equal(summary.grand,14);assert.equal(summary.products[0].total,14);
assert.equal(accountForRoute({type:'store',name:'Font Pólvora'}).id,'fontpolvora');assert.equal(accountForRoute({type:'admin'}).id,'admin');
console.log('PASS: individual shop tables, daily total, fixed/extra quantities, closed shops and account selector.');

// Exclusions affect exactly the settlement, not operational units or line valuations.
const products=[{id:'p1',name:'Barra',price:.5,iva:4},{id:'p2',name:'Chía',price:1.2,iva:4},{id:'p3',name:'Donuts',price:.8,iva:10},{id:'p4',name:'Croissants',price:.90,iva:10}];
const net={p1:100,p2:50,p3:80,p4:60};
const before=JSON.stringify(net);
const normal=t.computeBilling(net,products,0,false);
const excluded=t.computeBilling(net,products,0,false,['p2','p3']);
assert.equal(normal.suma,228);assert.equal(excluded.suma,104);assert.equal(JSON.stringify(net),before);
assert.equal(products[1].price*net.p2,60);assert.equal(products[2].price*net.p3,64);
const reduced=t.computeBilling(net,products,30,false,['p2','p3']);
assert(Math.abs(reduced.discount-31.2)<1e-8);
assert(Math.abs(reduced.base-72.8)<1e-8);
assert(Math.abs(reduced.vat-5.18)<1e-8);
const inclusive=t.computeBilling(net,products,30,true,['p2','p3']);
assert(Math.abs(inclusive.total-72.8)<1e-8);
assert.equal(t.computeBilling(net,products,30,true,products.map(p=>p.id)).total,0);
assert.equal(t.computeBilling(net,products,0,false,[]).suma,228);
assert.equal(JSON.stringify(t.cleanValue('config',{excludedProducts:['p2','p3','p2','bad']}).excludedProducts),'["p2","p3"]');
assert.equal(JSON.stringify(t.cleanValue('config',{}).excludedProducts),'[]');
const days=t.historyDates('2027-01-03');assert.equal(days.length,7);assert.equal(days[0],'2027-01-03');assert.equal(days[6],'2026-12-28');
const history=t.historyDay('Montilivi','2027-01-02',{p1:{c:5,e:3},p2:{c:0,e:0},p8:{c:1,e:0},_t:123},{p1:{n:2,r:1}},standing,[],products);
assert.equal(history.total,9);assert.equal(history.submitted,true);assert.equal(history.lines[0].n,2);assert.equal(history.lines[0].r,1);assert.equal(history.lines[1].total,0);assert(history.lines.some(p=>p.id==='p8'&&p.total===1));
assert.equal(t.historyDay('Montilivi','2027-01-02',null,null,standing,[],products).total,10);
assert.equal(t.historyDay('Font Pólvora','2027-01-03',null,null,standing,[],products).total,0);
const snap={catalog:products,discountPct:0,stores:Object.fromEntries(t.STORES.map(s=>[s,{ordered:net,abon:{},net,billing:excluded}]))};
const old=t.archivedClosing(snap,t.STORES);assert.equal(old.net.p2,200);assert.equal(old.b.suma,416);assert.equal(t.archivedClosing(snap,['Montilivi']).b.suma,104);
assert.equal(t.sumBilling([excluded,excluded]).suma,208);
console.log('PASS: 7 days across months, order details, zero quantities, returns, frozen archives, selections, financial totals, unchanged unit and line values.');

// The fixed catalogue is an ordered 31-item list. No zero-quantity row is omitted.
const fixedCatalogue=Array.from({length:31},(_,i)=>({id:'p'+i,name:'Synthetic article '+i,price:1,iva:4}));
const reversed=fixedCatalogue.slice().reverse();
const canonical=t.cleanValue('catalog',reversed);
assert.equal(JSON.stringify(canonical.map(p=>p.id)),JSON.stringify(fixedCatalogue.map(p=>p.id)));
assert.throws(()=>t.cleanValue('catalog',fixedCatalogue.slice(1)));
assert.throws(()=>t.cleanValue('catalog',[...fixedCatalogue.slice(0,30),fixedCatalogue[0]]));
const prod31=t.dailyProduction('2027-01-03',{'Montilivi':{p10:{c:3,e:2},_t:123}},Object.fromEntries(t.STORES.map(s=>[s,[]])),[],canonical);
const orderedIds=JSON.stringify(fixedCatalogue.map(p=>p.id));
assert.equal(JSON.stringify(prod31.products.map(p=>p.id)),orderedIds);
assert.equal(prod31.products[10].total,5);assert.equal(prod31.products[0].total,0);
for(const shop of prod31.shops){assert.equal(JSON.stringify(shop.lines.map(p=>p.id)),orderedIds);}
assert.equal(prod31.shops[3].closed,true);assert.equal(prod31.shops[3].lines.length,31);
const hist31=t.historyDay('Montilivi','2027-01-02',{p28:{c:1,e:0},_t:55},null,[],[],canonical);
assert.equal(JSON.stringify(hist31.lines.map(p=>p.id)),orderedIds);assert.equal(hist31.lines[28].total,1);
assert(!source.includes('FR.removeProduct('));assert(!source.includes('FR.addProduct('));assert(!source.includes('catalog.filter(p=>mu.ordered'));
console.log('PASS: locked 31-item catalogue, canonical ordering, all rows in all four shops and consolidated production including zero quantities, history and closed stores.');


// Remember-access behavior: use synthetic session values, never credentials.
function testStorage(){const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};}
const persistent=testStorage(), tab=testStorage();
const fakeSession=JSON.stringify({access_token:'synthetic-access-token',refresh_token:'synthetic-refresh-token'});
persistent.setItem('other-forn-roca-app','untouched');
let storage=createAccessStorage(persistent,tab);
assert.equal(storage.canRemember,true);
assert.equal(storage.storage.getItem(SESSION_KEY),null);
storage.choose(true);storage.storage.setItem(SESSION_KEY,fakeSession);
assert.equal(persistent.getItem(SESSION_KEY),fakeSession);
assert.equal(tab.getItem(SESSION_KEY),null);
assert(storage.savedForNextVisit());
// New tab/new app launch restores only the saved Supabase session.
storage=createAccessStorage(persistent,testStorage());
assert.equal(storage.storage.getItem(SESSION_KEY),fakeSession);
assert(storage.savedForNextVisit());
storage.clear();
assert.equal(persistent.getItem(SESSION_KEY),null);
assert.equal(persistent.getItem('other-forn-roca-app'),'untouched');
// Unchecked sessions survive reload in the same tab, not a new tab.
storage=createAccessStorage(persistent,tab);
storage.choose(false);storage.storage.setItem(SESSION_KEY,fakeSession);
assert.equal(persistent.getItem(SESSION_KEY),null);
assert.equal(tab.getItem(SESSION_KEY),fakeSession);
assert.equal(createAccessStorage(persistent,tab).storage.getItem(SESSION_KEY),fakeSession);
assert.equal(createAccessStorage(persistent,testStorage()).storage.getItem(SESSION_KEY),null);
storage.clear();
assert.equal(tab.getItem(SESSION_KEY),null);
// Existing remembered sessions are migrated without changing the saved token.
persistent.setItem(SESSION_KEY,fakeSession);
storage=createAccessStorage(persistent,tab);
assert.equal(storage.storage.getItem(SESSION_KEY),fakeSession);
storage.choose(false);
assert.equal(persistent.getItem(SESSION_KEY),null);
storage.storage.setItem(SESSION_KEY,fakeSession);
storage.storage.removeItem(SESSION_KEY);
assert.equal(storage.storage.getItem(SESSION_KEY),null);
// Browser-storage failure is safe: fallback remains in memory.
const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');},removeItem(){throw Error('blocked');}};
storage=createAccessStorage(blocked,blocked);
assert.equal(storage.canRemember,false);
storage.choose(true);storage.storage.setItem(SESSION_KEY,fakeSession);
assert.equal(storage.storage.getItem(SESSION_KEY),fakeSession);
assert.equal(storage.savedForNextVisit(),false);
storage.clear();assert.equal(storage.storage.getItem(SESSION_KEY),null);
for(const a of ACCOUNTS){
  sandbox.location.hash=a.role==='store'?'#tienda/'+encodeURIComponent(a.store):'#'+a.role;
  t.login();
  assert(loginElements['fr-root'].innerHTML.includes('value="'+a.id+'" selected'));
  assert(loginElements['fr-root'].innerHTML.includes('id="fr-remember" type="checkbox"'));
  assert(loginElements['fr-root'].innerHTML.includes('Recordar mi acceso en este dispositivo'));
  assert(!/<input id="fr-remember"[^>]* checked/.test(loginElements['fr-root'].innerHTML));
}
sandbox.accessStorage.canRemember=false;t.login();
assert(/<input id="fr-remember"[^>]* disabled/.test(loginElements['fr-root'].innerHTML));
assert(source.includes('accessStorage.choose(remember);const {error}=await client.auth.signInWithPassword'));
assert(source.includes('finally{accessStorage.clear();login();}'));
console.log('PASS: optional session persistence, new-tab restore, temporary session, logout isolation, blocked storage and checkbox on all 6 login routes. No production calls.');

// The production shift follows the same delivery across the cutoff and midnight.
const shiftConfig={cutoffHour:21,cutoffMinute:0,holidays:[]};
for(const [time,expected] of [['2027-01-02T18:00','2027-01-03'],['2027-01-02T20:59:59','2027-01-03'],['2027-01-02T21:00','2027-01-03'],['2027-01-03T00:00','2027-01-03'],['2027-01-03T06:59:59','2027-01-03'],['2027-01-03T07:00','2027-01-04'],['2026-12-31T14:00','2027-01-02'],['2027-01-01T04:30','2027-01-02'],['2027-12-24T20:00','2027-12-26']])assert.equal(t.productionDate(new Date(time),[]),expected,time);
assert.equal(t.productionPhase('2027-01-03',new Date('2027-01-02T20:59:59'),shiftConfig,'2027-01-03'),'live');
assert.equal(t.productionPhase('2027-01-03',new Date('2027-01-02T21:00'),shiftConfig,'2027-01-04'),'final');
assert.equal(t.productionPhase('2027-01-03',new Date('2027-01-03T06:59'),shiftConfig,'2027-01-04'),'final');
assert.equal(t.productionPhase('2027-01-01',new Date('2026-12-31T14:00'),shiftConfig,'2027-01-01'),'closed_day');
assert.equal(t.productionPhase('2027-01-02',new Date('2026-12-31T14:00'),shiftConfig,'2027-01-01'),'future');
console.log('PASS production date: live, 21:00 cutoff, midnight, 07:00 handoff, holidays and future dates.');

// December double orders: delivery dates only, from 2027, never retroactive.
for(const [date,expected] of [['2026-12-24',false],['2026-12-31',false],['2027-12-23',false],['2027-12-24',true],['2027-12-25',false],['2027-12-30',false],['2027-12-31',true],['2028-01-01',false],['2028-12-24',true],['2028-12-31',true]])assert.equal(t.isDoubleDelivery(date),expected,date);
const specialStanding=[{from:'2026-01-01',wd:{p1:20},we:{p1:30}}],specialRecord={p1:{c:22,e:5}};
for(const date of ['2027-12-24','2027-12-31']){
 assert.equal(t.dayUnits('Montilivi',date,null,specialStanding,[],catalog).p1,40);
 assert.equal(t.dayUnits('Montilivi',date,specialRecord,specialStanding,[],catalog).p1,44);
 assert.equal(t.resolveDayLine(null,{p1:0},'p1',date).e,0);
 assert.equal(t.dayUnits('Montilivi',date,{p1:{c:0,e:5}},specialStanding,[],catalog).p1,0);
 assert.equal(t.historyDay('Montilivi',date,specialRecord,null,specialStanding,[],catalog).lines[0].e,22);
}
assert.equal(t.dayUnits('Montilivi','2026-12-31',specialRecord,specialStanding,[],catalog).p1,27);
assert.equal(t.dayUnits('Montilivi','2027-12-30',specialRecord,specialStanding,[],catalog).p1,27);
assert.equal(t.dayUnits('Font Pólvora','2028-12-24',specialRecord,specialStanding,[],catalog).p1,0);
console.log('PASS annual double delivery, ordinary orders, historical preservation, closed stores, zero and history.');
