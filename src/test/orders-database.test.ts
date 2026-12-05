// @vitest-environment node
import { beforeAll,beforeEach,afterEach,afterAll,describe,it,expect } from 'vitest';
import postgres from 'postgres';
import { randomUUID } from 'node:crypto';
import seed from '@/orders/catalog-seed.json';
const socket=process.env.FORNROCA_LOCAL_TEST_SOCKET;
if(socket&&!socket.startsWith('/tmp/fornroca-'))throw new Error('LOCAL_SOCKET_REQUIRED');
const sql=postgres({host:socket||'/tmp/fornroca-unused',port:55432,user:'local_test',password:'',database:'postgres',ssl:false,max:2});
let a:string,b:string,ua:string,ub:string,master:string,session:string,market:string,otherMarket:string,drinks:string;
async function quantity(shop:string,product:string,delta:number|null=1,value:number|null=null,revision:number|null=null,operation=randomUUID()){
 const [r]=await sql`select order_change_quantity(${operation},${ua},${shop},${product},${delta},${value},${revision}) as line`;return r.line;
}
async function start(){const [r]=await sql`select order_start_market(${master}) as id`;return r.id as string;}
async function mark(purchase:string,product:string,state='bought'){await sql`select order_mark_market(${purchase},${product},${state},${master},${randomUUID()})`;}
async function asUser(user:string,query:string,aal='aal1'){
 return sql.begin(async tx=>{await tx`set local role authenticated`;await tx`select set_config('request.jwt.claim.sub',${user},true)`;await tx`select set_config('request.jwt.claims',${JSON.stringify({session_id:session,aal})},true)`;return tx.unsafe(query);});
}
describe.skipIf(!socket)('Procurement on isolated PostgreSQL',()=>{
 beforeAll(async()=>{
  for(const p of seed){const [c]=await sql`insert into order_categories(provider,name,position) values(${p.provider},${p.category},${p.position}) on conflict(provider,name) do update set name=excluded.name returning id`;
   await sql`insert into order_products(provider,category_id,seed_key,name,promotion,position) values(${p.provider},${c.id},${`${p.provider}:${p.position}`},${p.name},${p.promotion},${p.position}) on conflict(seed_key) do nothing`;
  }
 });
 afterAll(async()=>{await sql.end();});
 beforeEach(async()=>{
  ua=randomUUID();ub=randomUUID();master=randomUUID();session=randomUUID();
  await sql`insert into auth.users(id) values(${ua}),(${ub}),(${master})`;
  const shops=await sql`insert into order_shops(slug,name) values(${randomUUID()},'Local A'),(${randomUUID()},'Local B') returning id`;a=shops[0].id;b=shops[1].id;
  await sql`insert into order_roles(user_id,role,shop_id) values(${ua},'shop',${a}),(${ub},'shop',${b}),(${master},'master',null)`;
  await sql`insert into order_devices(session_id,user_id,shop_id,pin_version) values(${session},${ua},${a},1)`;
  const [cm]=await sql`select id from order_categories where provider='market' limit 1`;const [cd]=await sql`select id from order_categories where provider='drinks' limit 1`;
  const ps=await sql`insert into order_products(provider,category_id,name) values('market',${cm.id},'Local market'),('market',${cm.id},'Other local market'),('drinks',${cd.id},'Local drinks') returning id`;market=ps[0].id;otherMarket=ps[1].id;drinks=ps[2].id;
 });
 afterEach(async()=>{await sql`update order_lines set quantity=0,purchased=0,out_of_stock=false where shop_id in(${a},${b})`;await sql`update order_purchases set status='closed',finished_at=now() where status='open'`;});
 it('initializes 90 references and four official shop names idempotently',async()=>{
  expect((await sql`select id from order_products where seed_key like 'market:%'`).length).toBe(50);expect((await sql`select id from order_products where seed_key like 'drinks:%'`).length).toBe(40);
  expect((await sql`select name from order_shops where slug in('montilivi','font','cangibert','pl-barco') order by position`).map(s=>s.name)).toEqual(['MONTILIVI','FONT','CANGIBERT','PL.BARCO']);
 });
 it('preserves twelve concurrent clicks and replays the same operation only once',async()=>{
  await Promise.all(Array.from({length:12},()=>quantity(a,market)));const op=randomUUID();const [one,two]=await Promise.all([quantity(a,market,1,null,null,op),quantity(a,market,1,null,null,op)]);expect(one.quantity).toBe(13);expect(two.quantity).toBe(13);const [l]=await sql`select quantity from order_lines where shop_id=${a} and product_id=${market}`;expect(l.quantity).toBe(13);
 });
 it('rejects negatives and conflicting absolute replacements',async()=>{
  await expect(quantity(a,market,-1)).rejects.toThrow('INVALID_QUANTITY');await quantity(a,market);await expect(quantity(a,market,null,5,0)).rejects.toThrow('QUANTITY_CONFLICT');const current=await quantity(a,market,null,5,1);expect(current.quantity).toBe(5);
 });
 it('hides other shops and denies direct client writes',async()=>{
  await quantity(a,market);await quantity(b,market);expect((await asUser(ua,`select * from order_lines where shop_id='${b}'`)).length).toBe(0);expect((await asUser(ua,`select * from order_lines where shop_id='${a}'`)).length).toBe(1);
  await expect(asUser(ua,`update order_lines set quantity=9 where shop_id='${a}'`)).rejects.toThrow(/permission denied/);
  await expect(asUser(ua,`select pin_hash from order_shops where id='${a}'`)).rejects.toThrow(/permission denied/);
 });
 it('expires devices at 90 days and immediately respects revocation',async()=>{
  const [device]=await sql`select extract(epoch from expires_at-created_at)/86400 as days from order_devices where session_id=${session}`;expect(Number(device.days)).toBe(90);
  await sql`update order_devices set expires_at=now()-interval '1 second' where session_id=${session}`;expect((await asUser(ua,`select id from order_shops where id='${a}'`)).length).toBe(0);
  await sql`update order_devices set expires_at=now()+interval '90 days',revoked_at=now() where session_id=${session}`;expect((await asUser(ua,`select id from order_shops where id='${a}'`)).length).toBe(0);
 });
 it('requires aal2 for a master with an enrolled authenticator',async()=>{
  expect((await asUser(master,`select id from order_shops where id='${a}'`)).length).toBe(1);await sql`insert into auth.mfa_factors(user_id,status) values(${master},'verified')`;expect((await asUser(master,`select id from order_shops where id='${a}'`)).length).toBe(0);expect((await asUser(master,`select id from order_shops where id='${a}'`,'aal2')).length).toBe(1);
 });
 it('turns five purchased units plus three new requests into eight total and three pending',async()=>{
  await quantity(a,market,null,3,0);await quantity(b,market,null,2,0);const purchase=await start();await mark(purchase,market);await quantity(a,market);await quantity(a,market);await quantity(a,market);
  const [l]=await sql`select sum(quantity) as total,sum(purchased) as bought,sum(quantity-purchased) as pending from order_lines where product_id=${market}`;expect(Number(l.total)).toBe(8);expect(Number(l.bought)).toBe(5);expect(Number(l.pending)).toBe(3);
  await expect(quantity(a,market,null,2,5)).rejects.toThrow('ALREADY_PURCHASED');await expect(sql`select order_finish_market(${purchase},${master})`).rejects.toThrow('UNRESOLVED_PRODUCTS');await mark(purchase,market,'out');await sql`select order_finish_market(${purchase},${master})`;
  const [after]=await sql`select quantity,purchased,out_of_stock from order_lines where shop_id=${a} and product_id=${market}`;expect(after.quantity).toBe(3);expect(after.purchased).toBe(0);expect(after.out_of_stock).toBe(true);
 });
 it('keeps out-of-stock requests and never touches drinks during market finalization',async()=>{
  await quantity(a,market);await quantity(b,otherMarket);await quantity(a,drinks);const purchase=await start();await mark(purchase,market,'out');await mark(purchase,otherMarket);await Promise.all([sql`select order_finish_market(${purchase},${master})`,sql`select order_finish_market(${purchase},${master})`]);
  expect((await sql`select quantity from order_lines where shop_id=${a} and product_id=${market}`)[0].quantity).toBe(1);expect((await sql`select quantity from order_lines where shop_id=${b} and product_id=${otherMarket}`)[0].quantity).toBe(0);expect((await sql`select quantity from order_lines where shop_id=${a} and product_id=${drinks}`)[0].quantity).toBe(1);
 });
 it('undoes a purchase without deleting the original requests',async()=>{
  await quantity(a,market,null,5,0);const purchase=await start();await mark(purchase,market);await mark(purchase,market,'undo');const [l]=await sql`select quantity,purchased from order_lines where shop_id=${a} and product_id=${market}`;expect(l.quantity).toBe(5);expect(l.purchased).toBe(0);
 });
 it('prepares drinks without resetting and refuses a stale copied snapshot',async()=>{
  await quantity(a,drinks);const [p]=await sql`select order_prepare_drinks(${a},${master}) as id`;expect((await sql`select quantity from order_lines where shop_id=${a} and product_id=${drinks}`)[0].quantity).toBe(1);await quantity(a,drinks);await expect(sql`select order_finish_drinks(${p.id},${master})`).rejects.toThrow('ORDER_CHANGED');expect((await sql`select quantity from order_lines where shop_id=${a} and product_id=${drinks}`)[0].quantity).toBe(2);
 });
 it('resets only the prepared drinks shop and preserves historical names',async()=>{
  await quantity(a,drinks);await quantity(b,drinks);await quantity(a,market);const [p]=await sql`select order_prepare_drinks(${a},${master}) as id`;await sql`select order_finish_drinks(${p.id},${master})`;
  expect((await sql`select quantity from order_lines where shop_id=${a} and product_id=${drinks}`)[0].quantity).toBe(0);expect((await sql`select quantity from order_lines where shop_id=${b} and product_id=${drinks}`)[0].quantity).toBe(1);expect((await sql`select quantity from order_lines where shop_id=${a} and product_id=${market}`)[0].quantity).toBe(1);
  await sql`update order_shops set name='Renamed local' where id=${a}`;await sql`update order_products set name='Renamed product' where id=${drinks}`;const [h]=await sql`select shop_name,product_name from order_history_lines where purchase_id=${p.id}`;expect(h.shop_name).toBe('Local A');expect(h.product_name).toBe('Local drinks');
  await expect(sql`update order_history_lines set purchased=2 where purchase_id=${p.id}`).rejects.toThrow('ORDER_HISTORY_IMMUTABLE');await expect(sql`update order_purchases set observations='changed' where id=${p.id}`).rejects.toThrow('ORDER_HISTORY_IMMUTABLE');
 });
 it('does not allow deactivation with pending quantities',async()=>{
  await quantity(a,market);await expect(sql`update order_shops set active=false where id=${a}`).rejects.toThrow('PENDING_QUANTITIES');await expect(sql`update order_products set active=false where id=${market}`).rejects.toThrow('PENDING_QUANTITIES');
 });
 it('adds another store to consolidated data without changing code',async()=>{
  const [extra]=await sql`insert into order_shops(slug,name) values(${randomUUID()},'Fifth local store') returning id`;await quantity(extra.id,market);expect((await asUser(master,`select id from order_shops where id='${extra.id}'`)).length).toBe(1);expect(Number((await sql`select sum(quantity) as quantity from order_lines where product_id=${market}`)[0].quantity)).toBe(1);await sql`update order_lines set quantity=0 where shop_id=${extra.id}`;
 });
});