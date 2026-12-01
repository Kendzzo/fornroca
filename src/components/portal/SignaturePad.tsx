import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Eraser } from 'lucide-react';
import { InfoHint } from './InfoHint';

interface Props {
  onChange: (dataUrl: string | null) => void;
}

export function SignaturePad({ onChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const hasInkRef = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    const c = canvasRef.current!;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const ctx = c.getContext('2d')!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = getComputedStyle(c).color;
  }, []);

  const pos = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const start = (e: React.PointerEvent) => {
    e.preventDefault();
    canvasRef.current!.setPointerCapture(e.pointerId);
    drawing.current = true;
    const ctx = canvasRef.current!.getContext('2d')!;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    e.preventDefault();
    const ctx = canvasRef.current!.getContext('2d')!;
    const p = pos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    if (!hasInkRef.current) { hasInkRef.current = true; setHasInk(true); }
  };
  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    onChange(hasInkRef.current ? canvasRef.current!.toDataURL('image/png') : null);
  };
  const clear = () => {
    const c = canvasRef.current!;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    hasInkRef.current = false;
    setHasInk(false);
    onChange(null);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <p className="text-lg font-medium">Dibuja tu firma</p>
        <InfoHint text="Con el móvil, desliza el dedo dentro del recuadro. Con el ordenador, mantén pulsado el ratón mientras firmas." />
      </div>
      <div className="relative rounded-md border-2 border-dashed border-material bg-card">
        <canvas
          ref={canvasRef}
          aria-label="Zona para firmar con el dedo"
          className="block h-44 w-full touch-none text-foreground"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onPointerLeave={end}
        />
        {!hasInk && <span className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-lg text-muted-foreground">Firma aquí con el dedo</span>}
      </div>
      <Button type="button" variant="outline" onClick={clear}><Eraser className="mr-2 h-4 w-4" /> Borrar y volver a firmar</Button>
    </div>
  );
}
