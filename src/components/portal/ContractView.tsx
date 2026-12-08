import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Loader2 } from 'lucide-react';
import { InfoHint } from './InfoHint';
import { PdfReader } from './PdfReader';
import type { Tables } from '@/integrations/supabase/types';

export function ContractView({ worker }: { worker: Tables<'workers'> }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true); setError(false);
      if (worker.contract_path) {
        const { data, error } = await supabase.storage.from('worker-files').createSignedUrl(worker.contract_path, 3600);
        if (error) setError(true);
        setUrl(data?.signedUrl ?? null);
      }
      setLoading(false);
    })();
  }, [worker.contract_path]);

  return (
    <section className="space-y-5">
      <div className="flex items-center gap-3">
        <h2 className="heading-editorial text-foreground">Tu Contrato</h2>
        <InfoHint text="Aquí puedes leer tu contrato. Usa las flechas para cambiar de página o «Abrir en grande» si las letras se ven pequeñas." />
      </div>
      {loading ? <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-material" /></div> : error ? (
        <p role="alert" className="rounded-md border border-border bg-card p-8 text-center text-lg text-destructive">No se pudo cargar el contrato. Vuelve al menú y entra otra vez.</p>
      ) : !url ? (
        <p className="rounded-md border border-border bg-card p-8 text-center text-lg text-muted-foreground">Todavía no hay contrato subido. La empresa lo añadirá pronto.</p>
      ) : (
        <PdfReader url={url} />
      )}
    </section>
  );
}
