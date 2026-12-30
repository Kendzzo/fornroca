import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { ACCOUNTS, accountForRoute, managedAccounts, validPassword } from '../supabase/functions/_shared/comandas-accounts.js';
// Exercise actual business and role routing code without starting an external backend.
let source=readFileSync(new URL('../comandes/main.js',import.meta.url),'utf8').replace(/^\s*import .*?;\n/gm,'');
source=source.replace(/if\(client\)client\.auth\.onAuthStateChange[\s\S]*?\ninit\(\);/, `globalThis.test={allowed,hashRoute,defaultRoute,cleanValue,computeBilling,dayUnits,dailyProduction,STORES,withProfileChange, getProfile, setAccess:a=>access=a};`);
const window={addEventListener(){}};
const sandbox={ACCOUNTS,accountForRoute,managedAccounts,validPassword,window,location:{hash:''},client:null,setInterval(){},clearTimeout(){},console};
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
