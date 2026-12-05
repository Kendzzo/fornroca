import { useEffect,useState } from 'react';
import { Minus,Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { validQuantity } from './model';
export function QuantityControl({name,quantity,purchased=0,onChange,disabled=false}:{name:string;quantity:number;purchased?:number;onChange:(delta?:number,value?:number)=>void;disabled?:boolean}){
 const [editing,setEditing]=useState(false),[value,setValue]=useState(String(quantity));useEffect(()=>{if(!editing)setValue(String(quantity));},[quantity,editing]);
 const commit=()=>{setEditing(false);if(validQuantity(value)&&Number(value)>=purchased){if(Number(value)!==quantity)onChange(undefined,Number(value));}else setValue(String(quantity));};
 return <div className="flex items-center gap-2 w-[200px] shrink-0"><Button variant="outline" className="orders-step" aria-label={`Quitar una unidad de ${name}`} disabled={disabled||quantity<=purchased} onClick={()=>onChange(-1)}><Minus/></Button><input aria-label={`Cantidad de ${name}`} inputMode="numeric" pattern="[0-9]*" className="orders-count" disabled={disabled} value={value} onFocus={()=>setEditing(true)} onChange={e=>setValue(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/><Button className="orders-step" aria-label={`Añadir una unidad de ${name}`} disabled={disabled||quantity>=99999} onClick={()=>onChange(1)}><Plus/></Button></div>;
}