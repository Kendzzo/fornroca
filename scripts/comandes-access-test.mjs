import assert from 'node:assert/strict';
import {handleAdminRequest} from '../supabase/functions/comandas-access/handler.js';
import {ACCOUNTS} from '../supabase/functions/_shared/comandas-accounts.js';

const admin=ACCOUNTS.find(x=>x.id==='admin'), store=ACCOUNTS.find(x=>x.id==='montilivi');
const good='SyntheticTest12345';
let rows=[],users=new Map(),written=[];
const deps={
  authenticate:async token=>token==='admin-token'?{email:admin.email,role:'admin',store:null}:token==='store-token'?{email:store.email,role:'store',store:store.store}:token==='wrong-admin'?{email:'elsewhere@example.invalid',role:'admin',store:null}:null,
  listAccess:async()=>rows,
  getUser:async id=>users.get(id),
  createUser:async (email,p)=>{written.push(['create',email]);const u={id:'synthetic-store-id',email,app_metadata:{comandas_managed:true}};users.set(u.id,u);return u;},
  updatePassword:async(id,p)=>{written.push(['update',id]);},
  insertAccess:async(row)=>{written.push(['insert',row.user_id]);rows.push(row);}
};
for(const token of ['store-token','wrong-admin','bad',''])assert([401,403].includes((await handleAdminRequest(token,{action:'setPassword',account:'montilivi',password:good},deps)).status));
assert.equal(written.length,0);
let r=await handleAdminRequest('admin-token',{action:'list'},deps);assert.equal(r.body.accounts.length,5);assert(r.body.accounts.every(x=>x.status==='pending'));
for(const body of [{action:'setPassword',account:'admin',password:good},{action:'setPassword',account:'montilivi',password:'short'},{action:'setPassword',account:'montilivi',password:good,user_id:'victim'}])assert.equal((await handleAdminRequest('admin-token',body,deps)).status,400);
assert.equal(written.length,0);
r=await handleAdminRequest('admin-token',{action:'setPassword',account:'montilivi',password:good},deps);assert.equal(r.body.status,'created');
assert.equal(rows.length,1);assert.equal(rows[0].store,'Montilivi');assert.equal(rows[0].role,'store');
r=await handleAdminRequest('admin-token',{action:'setPassword',account:'montilivi',password:good},deps);assert.equal(r.body.status,'updated');assert.equal(written.filter(x=>x[0]==='update').length,1);
users.get('synthetic-store-id').app_metadata.comandas_managed=false;
r=await handleAdminRequest('admin-token',{action:'setPassword',account:'montilivi',password:good},deps);assert.equal(r.status,409);assert.equal(written.filter(x=>x[0]==='update').length,1);
rows.push({...rows[0],user_id:'other'});assert.equal((await handleAdminRequest('admin-token',{action:'setPassword',account:'montilivi',password:good},deps)).status,409);
rows=[];const partial={...deps,insertAccess:async()=>{throw Error('db failure');}};
r=await handleAdminRequest('admin-token',{action:'setPassword',account:'montilivi',password:good},partial);assert.equal(r.status,409);
assert(!JSON.stringify(r).includes(good));
console.log('PASS: denied unauthenticated/store/wrong-admin requests, fixed five targets, validation, creation, reset, no takeover of existing accounts, duplicate and partial failure handling. Mocks only.');
