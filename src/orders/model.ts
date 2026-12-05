import type { Tables } from '@/integrations/supabase/types';
import { buildDrinksMessage } from '../../supabase/functions/_shared/order-message';
export type Supplier = 'market' | 'drinks';
export type Shop = Pick<Tables<'order_shops'>,'id'|'slug'|'name'|'position'|'active'|'last_market_at'|'last_drinks_at'>;
export type Product = Tables<'order_products'>;
export type Category = Tables<'order_categories'>;
export type Line = Tables<'order_lines'>;
export type Purchase = Tables<'order_purchases'>;
export type HistoryLine = Tables<'order_history_lines'>;
export type History = Pick<Purchase,'id'|'provider'|'started_at'|'finished_at'|'observations'> & {order_history_lines:HistoryLine[]};
export type Snapshot = {role:'shop'|'master';shop_id:string|null;shops:Shop[];products:Product[];categories:Category[];lines:Line[];purchase:Purchase|null;settings:{drinks_phone:string}|null};
export type QuantityOperation = {action:'quantity';operation_id:string;shop_id:string;product_id:string;delta?:number;value?:number;revision?:number};
export const supplierName=(p:string)=>p==='market'?'Gros Mercat':'Bebidas';
export function normalizeSearch(text:string){return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
export function validQuantity(value:string){return /^\d+$/.test(value)&&Number(value)<=99999;}
export function applyOperations(lines:Line[],operations:QuantityOperation[]):Line[]{
 const result=lines.map(l=>({...l}));
 for(const o of operations){let l=result.find(l=>l.shop_id===o.shop_id&&l.product_id===o.product_id);if(!l){l={shop_id:o.shop_id,product_id:o.product_id,quantity:0,purchased:0,out_of_stock:false,revision:0,updated_at:''};result.push(l);}l.quantity=o.value??Math.max(l.purchased,l.quantity+(o.delta??0));}
 return result;
}
export function dateLabel(value:string|null){return value?new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value)):'—';}
export function drinksMessage(shop:Shop,products:Product[],categories:Category[],lines:Line[],now=new Date()){
 return buildDrinksMessage(shop.name,products.filter(p=>p.provider==='drinks'),categories.filter(c=>c.provider==='drinks'),lines.filter(l=>l.shop_id===shop.id),now);
}