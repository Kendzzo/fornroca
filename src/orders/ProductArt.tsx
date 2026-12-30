import {useState} from 'react';
import photos from './catalog-photos.json';
import { productArt,type Art } from './catalog-art';

// A single accessible vector system: same scale, silhouette, background and line weight.
// Colors and text differentiate varieties; the product's actual catalog name remains authoritative.
function ProductIllustration({provider,name,compact=false}:{provider:string;name:string;compact?:boolean}){
 const art=productArt(provider,name);const {shape,color,label,badge}=art;
 const common={stroke:'#484038',strokeWidth:1.55,strokeLinejoin:'round' as const,strokeLinecap:'round' as const};
 const rect=(x:number,y:number,width:number,height:number,fill:string,rx=2)=><rect {...common} x={x} y={y} width={width} height={height} rx={rx} fill={fill}/>;
 const cap=(x=25,y=5,w=14)=><rect {...common} x={x} y={y} width={w} height={5} rx={1.8} fill="#e6dfd0"/>;
 const labelBox=(x=16,y=28,w=32,h=16,text=label)=><g><rect x={x} y={y} width={w} height={h} rx="2.5" fill="#fffdf5" opacity=".95"/><text x={x+w/2} y={y+h/2+2} fontFamily="system-ui,sans-serif" fontSize={Math.min(7.1,Math.max(3.9,w/(text.length*.62)))} fontWeight="800" textAnchor="middle" fill="#37322d">{text}</text></g>;
 const bottle=(type:Art['shape'])=>{const mini=type==='water-small';const y=mini?8:3;const narrow=type==='water'||mini;return <g transform={mini?'translate(6 6) scale(.8)':''}>{cap(25,y,14)}<path {...common} fill={color} fillOpacity={narrow ? .62 : .9} d={`M25 ${y+5}v6c0 3-3 5-7 7-3 2-4 5-4 9v20c0 5 4 7 8 7h20c4 0 8-2 8-7V${y+27}c0-4-1-7-4-9-4-2-7-4-7-7v-7z`}/><path d="M20 24v24" stroke="white" strokeWidth="3" opacity=".5" strokeLinecap="round"/>{labelBox(16,28,32,14)}{narrow&&<path d="M17 45h30M17 49h30" stroke="#6295a9" opacity=".5"/>}</g>};
 let visual:React.ReactNode;
 switch(shape){
 case 'water':case 'water-small':case 'bottle':case 'oil':case 'soda': visual=bottle(shape);break;
 case 'sport':visual=<>{cap(23,3,18)}<path {...common} fill={color} d="M25 8h14l2 5 8 4 2 7-4 9 3 12-4 12H18l-4-12 3-12-4-9 2-7 8-4z"/>{labelBox(18,26,28,18)}<path d="M18 45h28" stroke="white" opacity=".4"/></>;break;
 case 'clean':visual=<>{cap(26,3,12)}<path {...common} fill={color} d="M25 8h14v8l11 8v29q0 4-4 4H18q-4 0-4-4V29l11-13z"/>{labelBox(16,29,32,18)}<path d="M20 22v31" stroke="white" strokeWidth="2.5" opacity=".4"/></>;break;
 case 'spray':visual=<><path {...common} fill="#e5e9e2" d="M24 13V6h23v5H35l-1 6h-5V13z"/><path {...common} fill={color} d="M28 17h9l9 15 3 19q0 5-5 5H20q-5 0-5-5l4-19z"/>{labelBox(18,33,28,15)}</>;break;
 case 'squeeze':visual=<>{cap(23,3,18)}<path {...common} fill={color} d="M26 8h12l2 9c6 7 10 14 10 25v10q0 5-5 5H19q-5 0-5-5V42c0-11 4-18 10-25z"/>{labelBox(17,30,30,17)}</>;break;
 case 'jug':visual=<>{cap(16,3,15)}<path {...common} fill={color} fillRule="evenodd" d="M15 8h16l6 8h8q7 0 7 8v29q0 4-4 4H15q-4 0-4-4V18z M38 20v14h9V23q0-3-3-3z"/>{labelBox(14,32,30,16)}<path d="M15 20v32" stroke="white" opacity=".5" strokeWidth="2.5"/></>;break;
 case 'jar':visual=<>{rect(16,11,32,8,'#d7c3a3',2)}<path {...common} fill={color} d="M19 19h26l5 8v24q0 5-5 5H19q-5 0-5-5V27z"/><path d="M20 24v26" stroke="white" opacity=".48" strokeWidth="3"/>{labelBox(16,31,32,17)}</>;break;
 case 'can':visual=<><rect {...common} x="20" y="6" width="24" height="50" rx="5" fill={color}/><ellipse cx="32" cy="7" rx="11" ry="3" fill="#d5d9d7" {...common}/><path d="M28 7h7" stroke="#7f8583" strokeWidth="2" strokeLinecap="round"/><path d="M23 15v32" stroke="white" strokeWidth="2.5" opacity=".48"/>{labelBox(20,25,24,16)}<path d="M22 51h20" stroke="#d5d9d7" strokeWidth="3"/></>;break;
 case 'tin':visual=<><rect {...common} x="10" y="23" width="44" height="27" rx="4" fill={color}/><ellipse cx="32" cy="23" rx="22" ry="5" {...common} fill="#d7d9d5"/><ellipse cx="38" cy="23" rx="5" ry="2" fill="#a3a8a2"/>{labelBox(14,33,36,13)}</>;break;
 case 'carton':case 'carton-small':visual=<g transform={shape==='carton-small'?'translate(7 8) scale(.78)':''}><path {...common} fill="#f2eadc" d="M17 18l7-10h18l6 10v37H17z"/><path {...common} fill={color} d="M17 18h31v37H17z"/><path {...common} fill="#e6e5dc" d="M24 8h18v6H24z"/><rect x="33" y="10" width="7" height="4" rx="2" fill="white" stroke="#6e655b"/>{labelBox(19,31,27,15)}<path d="M20 22h25v4H20z" fill="white" opacity=".5"/></g>;break;
 case 'box':visual=<><path {...common} fill={color} d="M10 19l9-8h29l8 7v36H10z"/><path {...common} fill="#e6d9c0" d="M10 19h37l9-1-8-7H19z"/><path d="M47 19v35" stroke="#665b4e" opacity=".45"/>{labelBox(13,28,31,17)}</>;break;
 case 'bag':case 'pasta':visual=<><path {...common} fill={color} d="M16 8h32l-2 8 4 33-4 6H18l-4-6 4-33z"/><path d="M17 15h30M17 49h30" stroke="#665b4e" opacity=".5"/>{shape==='pasta'&&<g stroke="#fff0c4" strokeWidth="2.7" strokeLinecap="round"><path d="M22 20v8M28 19v9M34 20v8M40 19v9"/></g>}{labelBox(16,30,32,15)}</>;break;
 case 'sachet':visual=<>{rect(12,21,34,32,color,3)}{rect(18,14,34,31,'#eee4c5',3)}<path d="M21 19h28M21 40h28" stroke={color} strokeWidth="3"/>{labelBox(19,25,32,12)}</>;break;
 case 'cloth':visual=<><path {...common} fill={color} d="M8 32l25-16 23 12-25 16z"/><path {...common} fill={color} d="M8 32v9l23 13 25-16V28L31 44z"/><path stroke="#fff5b4" strokeWidth="2" d="M15 32l18 10 16-10" fill="none"/></>;break;
 case 'trash':visual=<><path {...common} fill={color} d="M15 27l9-12 8 4 8-4 9 12 4 22-4 7H15l-4-7z"/><path {...common} stroke="#eee7d8" fill="none" d="M24 15l4-6 4 10 4-10 4 6M16 46l4-16M48 46l-4-16"/></>;break;
 case 'broom':visual=<><path {...common} stroke="#92734b" strokeWidth="5" d="M38 5L27 36"/><path {...common} fill={color} d="M15 34h25l9 20H7z"/><path {...common} d="M13 53l5-16M22 53l3-16M31 53l-1-16M40 53l-4-16" stroke="#6e5942"/></>;break;
 case 'mop':visual=<><path stroke="#9d805d" strokeWidth="5" strokeLinecap="round" d="M37 4L31 31"/><path {...common} fill={color} d="M21 29h21v8H21z"/><path {...common} fill={color} d="M21 37L9 52l5 5 10-9 4 10 5-10 8 10 4-6 9 2-12-17z"/></>;break;
 case 'pole':visual=<><path {...common} stroke={color} strokeWidth="8" d="M16 55L47 8"/><path stroke="#e8dccb" strokeWidth="3" d="M18 52L45 11"/><path stroke="#796b5e" strokeWidth="8" strokeLinecap="round" d="M43 14l5-7"/></>;break;
 case 'sponge':visual=<><rect {...common} x="10" y="24" width="44" height="27" rx="6" fill="#e5bb58"/><path {...common} fill={color} d="M10 24q0-6 6-6h32q6 0 6 6v8H10z"/><circle cx="19" cy="40" r="2" fill="#c68c40"/><circle cx="34" cy="44" r="2" fill="#c68c40"/><circle cx="45" cy="39" r="2" fill="#c68c40"/></>;break;
 case 'scrub':visual=<><ellipse {...common} cx="32" cy="35" rx="23" ry="19" fill={color}/><g fill="none" stroke="#d6d9d8" strokeWidth="2"><path d="M17 27q24-17 30 3T15 45Q7 31 39 21t6 23Q12 53 18 29"/><path d="M13 35q21-19 35 0T21 48"/></g></>;break;
 case 'glove':visual=<path {...common} fill={color} d="M20 55l-3-12-8-12q-2-5 3-7l9 9V12q0-5 5-5t4 5v15-19q0-4 4-4t4 4v19-15q0-4 4-4t4 4v18-10q0-4 4-4t4 4v19q0 8-6 16z"/>;break;
 case 'napkins':visual=<><path {...common} fill={color} d="M8 29l26-14 22 12-25 15z"/><path {...common} fill="#f6f1e7" d="M8 29v10l23 14 25-15V27L31 42z"/><path fill="none" stroke="#a59e91" d="M9 34l22 13 24-14M9 38l22 13 24-14"/></>;break;
 case 'rolls':visual=<>{[14,35].map(x=><g key={x}>{rect(x,20,19,32,'#eee9df',3)}<ellipse {...common} cx={x+9.5} cy="20" rx="9.5" ry="5" fill="#f9f7f1"/><ellipse cx={x+9.5} cy="20" rx="3.4" ry="2" fill="#a99b83"/></g>)}<path d="M17 34v13M38 34v13" stroke="#fff" strokeWidth="2.5"/></>;break;
 }
 return <span className={`orders-art${compact?' orders-art-compact':''}`} aria-hidden="true"><svg viewBox="0 0 64 64" focusable="false" className="orders-art-svg"><rect x="0" y="0" width="64" height="64" rx="11" fill="#f5f1e8"/><ellipse cx="32" cy="57" rx="19" ry="3" fill="#75654d" opacity=".12"/>{visual}</svg>{badge&&<span className="orders-art-badge">{badge}</span>}</span>;
}

// Vendor photographs are visual references, not proof of the current contracted SKU.
export const productPhoto=(provider:string,name:string)=>{const key=provider+':'+name;return Object.prototype.hasOwnProperty.call(photos,key)?photos[key as keyof typeof photos]:null;};
export function ProductArt({provider,name,compact=false}:{provider:string;name:string;compact?:boolean}){
 const photo=productPhoto(provider,name);const [failed,setFailed]=useState<string|null>(null);
 const src=photo?(import.meta.env.VITE_ORDERS_LOCAL_PHOTOS==='1'?`./photos/${photo.file}`:photo.url):null;
 if(!photo||!src||failed===src)return <ProductIllustration provider={provider} name={name} compact={compact}/>;
 return <span className={`orders-art orders-photo${compact?' orders-art-compact':''}`} aria-hidden="true" title={`Foto de referencia · ${photo.sourceTitle}`}><img alt="" src={src} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(src)} width="192" height="192"/></span>;
}
