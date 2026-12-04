import {useEffect,useRef,useState} from 'react';
import type {PointerEvent} from 'react';
import {Button} from '@/components/ui/button';
import {Eraser} from 'lucide-react';
import {InfoHint} from './InfoHint';
export function SignaturePad({onChange}:{onChange:(dataUrl:string|null)=>void}) {
 const canvasRef=useRef<HTMLCanvasElement>(null),drawing=useRef<number|null>(null),ink=useRef(false),previous=useRef<{x:number;y:number}|null>(null),notify=useRef(onChange);
 notify.current=onChange;
 const [hasInk,setHasInk]=useState(false);
 useEffect(()=>{
  const canvas=canvasRef.current;if(!canvas)return;
  const observer=new ResizeObserver(()=>{
   const ratio=Math.min(window.devicePixelRatio||1,3),width=Math.round(canvas.clientWidth*ratio),height=Math.round(canvas.clientHeight*ratio);
   if(canvas.width===width&&canvas.height===height)return;
   const old=document.createElement('canvas');old.width=canvas.width;old.height=canvas.height;old.getContext('2d')?.drawImage(canvas,0,0);
   canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d');if(!ctx)return;
   if(ink.current)ctx.drawImage(old,0,0,width,height);
   ctx.setTransform(ratio,0,0,ratio,0,0);ctx.lineWidth=2.5;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=getComputedStyle(canvas).color;
   if(ink.current)notify.current(canvas.toDataURL('image/png'));
  });observer.observe(canvas);return()=>observer.disconnect();
 },[]);
 const point=(e:PointerEvent<HTMLCanvasElement>)=>{const r=e.currentTarget.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
 const start=(e:PointerEvent<HTMLCanvasElement>)=>{if(drawing.current!==null)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);drawing.current=e.pointerId;previous.current=point(e);};
 const move=(e:PointerEvent<HTMLCanvasElement>)=>{
  if(drawing.current!==e.pointerId||!previous.current)return;e.preventDefault();const ctx=e.currentTarget.getContext('2d');if(!ctx)return;
  const p=point(e),old=previous.current;if(Math.hypot(p.x-old.x,p.y-old.y)<0.5)return;
  ctx.beginPath();ctx.moveTo(old.x,old.y);ctx.lineTo(p.x,p.y);ctx.stroke();previous.current=p;ink.current=true;setHasInk(true);
 };
 const end=(e:PointerEvent<HTMLCanvasElement>)=>{if(drawing.current!==e.pointerId)return;drawing.current=null;previous.current=null;notify.current(ink.current?e.currentTarget.toDataURL('image/png'):null);};
 const clear=()=>{const c=canvasRef.current,ctx=c?.getContext('2d');if(!c||!ctx)return;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,c.width,c.height);ctx.restore();ink.current=false;setHasInk(false);notify.current(null);};
 return <div className="space-y-3"><div className="flex items-center gap-2"><p className="text-lg font-medium">Dibuja tu firma</p><InfoHint text="Firma con el dedo, ratón o lápiz dentro del recuadro. Puedes borrar y repetirla."/></div>
  <div className="relative rounded-md border-2 border-dashed border-material bg-card"><canvas ref={canvasRef} aria-label="Zona para firmar con el dedo" className="block aspect-[3/1] w-full touch-none text-foreground" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}/>{!hasInk&&<span className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-muted-foreground">Firma aquí con el dedo</span>}</div>
  <Button variant="outline" onClick={clear}><Eraser/> Borrar y volver a firmar</Button>
 </div>;
}
