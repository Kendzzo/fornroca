import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InfoHint } from './InfoHint';
import { PdfReader } from './PdfReader';
import type { Tables } from '@/integrations/supabase/types';

export function ContractView({ worker }: { worker: Tables<'workers'> }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(false); setUrl(null);
    const path = worker.contract_path;
    (async () => {
      try {
        if (path) {
          const { data, error } = await supabase.storage.from('worker-files').createSignedUrl(path, 300);
          if (cancelled) return;
          if (error || !data?.signedUrl) setError(true);
          else setUrl(data.signedUrl);
        }
      } catch { if (!cancelled) setError(true); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [worker.id, worker.contract_path, attempt]);

  return (
    <section className="space-y-5">
      <div className="flex items-center gap-3">
        <h2 className="heading-editorial text-foreground">Tu Contrato</h2>
        <InfoHint text="Aquí puedes leer tu contrato. Usa las flechas para cambiar de página o «Abrir en grande» si las letras se ven pequeñas." />
      </div>
      {loading ? <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-material" /></div> : error ? (
        <div className="space-y-3 rounded-md border border-border bg-card p-8 text-center"><p role="alert" className="text-lg text-destructive">No se pudo cargar el contrato.</p><Button variant="outline" onClick={()=>setAttempt(a=>a+1)}>Reintentar</Button></div>
      ) : !url ? (
        <p className="rounded-md border border-border bg-card p-8 text-center text-lg text-muted-foreground">Todavía no hay contrato subido. La empresa lo añadirá pronto.</p>
      ) : (
        <PdfReader url={url} />
      )}
    </section>
  );
}
