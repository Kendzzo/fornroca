import { useRef, useState } from 'react';
import { Eye, FileCheck2, FileUp, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { openPrivateFile, safeFileName, validateFile } from '@/portal/files';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { InfoHint } from './InfoHint';

type Worker = Tables<'workers'>;

export async function uploadWorkerContract(worker: Worker, file: File) {
  const invalid = validateFile(file, true);
  if (invalid) throw new Error(invalid);
  const path = `${worker.id}/contract/${Date.now()}-${safeFileName(file.name)}`;
  const { error: uploadError } = await supabase.storage.from('worker-files').upload(path, file, { contentType: 'application/pdf' });
  if (uploadError) throw new Error('No se pudo subir el contrato. Revisa el archivo e inténtalo otra vez.');
  const { error } = await supabase.from('workers').update({ contract_path: path }).eq('id', worker.id);
  if (error) {
    await supabase.storage.from('worker-files').remove([path]);
    throw new Error('No se pudo vincular el contrato a este trabajador. Inténtalo otra vez.');
  }
}

export function ContractUploadButton({ worker, onUploaded }: { worker: Worker; onUploaded: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (file: File) => {
    setBusy(true);
    try {
      await uploadWorkerContract(worker, file);
      toast.success(`Contrato de ${worker.full_name} guardado correctamente`);
      onUploaded();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo subir el contrato.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button type="button" variant={worker.contract_path ? 'outline' : 'default'} disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileUp className="mr-2 h-4 w-4" />}
        {busy ? 'Subiendo…' : worker.contract_path ? 'Sustituir PDF' : 'Subir contrato'}
      </Button>
      <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" tabIndex={-1} aria-label={`Seleccionar contrato de ${worker.full_name}`}
        onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ''; }} />
    </>
  );
}

export function ContractAdmin({ workers, onChange }: { workers: Worker[]; onChange: () => void }) {
  const [query, setQuery] = useState('');
  const normalized = query.trim().toLocaleLowerCase('es');
  const shown = workers.filter((worker) => `${worker.full_name} ${worker.dni}`.toLocaleLowerCase('es').includes(normalized));
  const uploaded = workers.filter((worker) => worker.contract_path).length;
  return (
    <section className="space-y-5 rounded-md border-2 border-material/30 bg-card p-5 md:p-6" aria-labelledby="contracts-title">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <h3 id="contracts-title" className="heading-section text-foreground">2. Contratos de los trabajadores</h3>
          <InfoHint text="Busca a la persona y sube su contrato en PDF. Solo ese trabajador y el administrador podrán abrirlo. Si subes otro, el nuevo será el visible en su espacio." />
        </div>
        <p className="text-muted-foreground">Un PDF por trabajador. Lo verá en su menú, dentro de «Tu Contrato».</p>
        <p className="flex items-center gap-2 text-sm font-medium"><FileCheck2 className="h-5 w-5 text-material" /> {uploaded} de {workers.length} trabajadores tienen contrato disponible</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="contract-worker-search">Buscar por nombre o DNI</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-muted-foreground" />
          <Input id="contract-worker-search" value={query} onChange={(event) => setQuery(event.target.value)} className="h-12 pl-10" placeholder="Escribe para encontrar a la persona" />
        </div>
      </div>
      {workers.length === 0 ? (
        <p className="rounded-md bg-secondary p-4 text-muted-foreground">Primero da de alta al trabajador en el apartado anterior.</p>
      ) : shown.length === 0 ? (
        <p className="rounded-md bg-secondary p-4 text-muted-foreground">No hay trabajadores que coincidan con esa búsqueda.</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {shown.map((worker) => (
            <li key={worker.id} className="flex flex-col gap-4 p-4 md:flex-row md:items-center">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="break-words font-medium">{worker.full_name} <span className="text-muted-foreground">· {worker.dni}</span></p>
                <Badge variant="outline" className={worker.contract_path ? '' : 'border-gold'}>{worker.contract_path ? 'Contrato disponible' : 'Falta el contrato'}</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {worker.contract_path && <Button type="button" variant="ghost" onClick={() => openPrivateFile(worker.contract_path ?? '')}><Eye className="mr-2 h-4 w-4" /> Ver PDF</Button>}
                <ContractUploadButton worker={worker} onUploaded={onChange} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
