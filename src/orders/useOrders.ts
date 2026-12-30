import { useCallback,useEffect,useRef,useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ordersClient,orderAction,OrderError } from './api';
import { applyOperations,type Snapshot,type QuantityOperation,type Line } from './model';
const key=(user:string,part:string)=>`fornroca-orders:${user}:${part}`;
function cached<T>(k:string,fallback:T):T{try{return JSON.parse(localStorage.getItem(k)||'null')??fallback;}catch{return fallback;}}
export function useOrders(session:Session|null){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[queue,setQueue]=useState<QuantityOperation[]>([]),[error,setError]=useState(''),[online,setOnline]=useState(navigator.onLine),[loading,setLoading]=useState(false),[blocked,setBlocked]=useState(false);
 const ownerRef=useRef<string|null>(null),refreshVersion=useRef(0);
 const queueRef=useRef<QuantityOperation[]>([]),sending=useRef(false),sessionRef=useRef(session),snapRef=useRef(snapshot),blockedRef=useRef(false);
 sessionRef.current=session;snapRef.current=snapshot;
 const saveQueue=useCallback((operations:QuantityOperation[])=>{const user=sessionRef.current?.user.id;if(!user)return;localStorage.setItem(key(user,'queue'),JSON.stringify(operations));queueRef.current=operations;setQueue(operations);},[]);
 const refresh=useCallback(async()=>{
  const current=sessionRef.current;if(!current||queueRef.current.length||!navigator.onLine)return;const version=++refreshVersion.current;
  try{setLoading(true);const next=await orderAction<Snapshot>({action:'sync'});if(sessionRef.current?.user.id!==current.user.id||version!==refreshVersion.current||queueRef.current.length)return;setSnapshot(next);localStorage.setItem(key(current.user.id,'snapshot'),JSON.stringify(next));setError('');}
  catch(e){if(version!==refreshVersion.current||sessionRef.current?.user.id!==current.user.id)return;setError(e instanceof Error?e.message:'No se pudo cargar el pedido.');if(e instanceof OrderError&&e.code==='SESSION_REVOKED'){setSnapshot(null);await ordersClient.auth.signOut({scope:'local'});}}
  finally{if(version===refreshVersion.current)setLoading(false);}
 },[]);
 const flush=useCallback(async()=>{
  if(sending.current||blockedRef.current||!navigator.onLine||!sessionRef.current)return;
  sending.current=true;
  const userId=sessionRef.current.user.id;++refreshVersion.current;setLoading(false);
  try{
   while(queueRef.current.length&&navigator.onLine&&sessionRef.current?.user.id===userId){
    const operation=queueRef.current[0];const {line}=await orderAction<{line:Line}>(operation);
    if(sessionRef.current?.user.id!==userId)return;
    setSnapshot(s=>s?{...s,lines:[...s.lines.filter(l=>l.shop_id!==line.shop_id||l.product_id!==line.product_id),line]}:s);
    saveQueue(queueRef.current.slice(1));
   }
   setError('');
  }catch(e){setError(e instanceof Error?e.message:'Cambio pendiente de guardar.');if(e instanceof OrderError&&e.code!=='NETWORK'){blockedRef.current=true;setBlocked(true);}}
  finally{sending.current=false;if(!queueRef.current.length)void refresh();}
 },[refresh,saveQueue]);
 useEffect(()=>{
  ++refreshVersion.current;setLoading(false);setError('');ownerRef.current=session?.user.id??null;if(!session){setSnapshot(null);queueRef.current=[];setQueue([]);return;}
  const pending=cached<QuantityOperation[]>(key(session.user.id,'queue'),[]);queueRef.current=pending;setQueue(pending);setSnapshot(cached<Snapshot|null>(key(session.user.id,'snapshot'),null));blockedRef.current=false;setBlocked(false);
  if(pending.length)void flush();else void refresh();
 },[session?.user.id,flush,refresh]);
 useEffect(()=>{const changed=()=>{setOnline(navigator.onLine);if(navigator.onLine){void flush();if(!queueRef.current.length)void refresh();}};window.addEventListener('online',changed);window.addEventListener('offline',changed);return()=>{window.removeEventListener('online',changed);window.removeEventListener('offline',changed);};},[flush,refresh]);
 useEffect(()=>{
  if(!session||!snapshot)return;
  const topic=snapshot.role==='master'?'orders:master':`orders:shop:${snapshot.shop_id}`;
  let timer:ReturnType<typeof setTimeout>|undefined;let subscribed=false;
  const invalidate=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!queueRef.current.length)void refresh();},180);};
  const channel=ordersClient.channel(topic,{config:{private:true}}).on('broadcast',{event:'changed'},invalidate).subscribe(status=>{if(status==='SUBSCRIBED'){if(subscribed)invalidate();subscribed=true;}});
  const focus=()=>{if(!queueRef.current.length)void refresh();};window.addEventListener('focus',focus);
  return()=>{clearTimeout(timer);window.removeEventListener('focus',focus);void ordersClient.removeChannel(channel);};
 },[session?.user.id,snapshot?.role,snapshot?.shop_id,refresh]);
 const change=useCallback((shopId:string,productId:string,delta?:number,value?:number)=>{
  const current=snapRef.current;if(!current||ownerRef.current!==sessionRef.current?.user.id)return;const base=current.lines.find(l=>l.shop_id===shopId&&l.product_id===productId);const previous=queueRef.current.filter(o=>o.shop_id===shopId&&o.product_id===productId).length;
  const operation:QuantityOperation={action:'quantity',operation_id:crypto.randomUUID(),shop_id:shopId,product_id:productId,...(value===undefined?{delta}:{value,revision:(base?.revision??0)+previous})};
  try{saveQueue([...queueRef.current,operation]);void flush();}catch{setError('El dispositivo no permite conservar el cambio. No se ha añadido.');}
 },[saveQueue,flush]);
 const review=useCallback(async()=>{
  // Explicitly discard only the rejected operation; remaining new requests survive.
  if(!window.confirm('El primer cambio no pudo aplicarse. ¿Descartarlo y consultar las cantidades actuales?'))return;
  saveQueue(queueRef.current.slice(1));blockedRef.current=false;setBlocked(false);setError('');if(queueRef.current.length)void flush();else void refresh();
 },[flush,refresh,saveQueue]);
 return{snapshot:snapshot&&ownerRef.current===session?.user.id?{...snapshot,lines:applyOperations(snapshot.lines,queue)}:null,error,online,loading,pending:queue.length,blocked,change,refresh,review,retry:flush};
}