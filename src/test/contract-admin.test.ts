import { afterEach, describe, expect, it, vi } from 'vitest';
import { uploadWorkerContract } from '@/components/portal/ContractAdmin';
import type { Tables } from '@/integrations/supabase/types';

const { upload, remove, update, eq } = vi.hoisted(() => ({ upload: vi.fn(), remove: vi.fn(), update: vi.fn(), eq: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: { from: () => ({ upload, remove }) },
    from: () => ({ update }),
  },
}));
vi.mock('@/components/portal/InfoHint', () => ({ InfoHint: () => null }));

const worker = { id: 'worker-1', full_name: 'Marta Puig Soler', contract_path: null } as Tables<'workers'>;
const pdf = new File(['%PDF-1.4'], 'contrato.pdf', { type: 'application/pdf' });

afterEach(() => vi.clearAllMocks());

describe('gestión privada de contratos', () => {
  it('guarda el PDF dentro del espacio del trabajador y vincula esa misma ruta', async () => {
    upload.mockResolvedValue({ error: null });
    update.mockReturnValue({ eq });
    eq.mockResolvedValue({ error: null });
    await uploadWorkerContract(worker, pdf);
    const path = upload.mock.calls[0][0] as string;
    expect(path).toMatch(/^worker-1\/contract\/\d+-contrato\.pdf$/);
    expect(upload.mock.calls[0][2]).toEqual({ contentType: 'application/pdf' });
    expect(update).toHaveBeenCalledWith({ contract_path: path });
    expect(eq).toHaveBeenCalledWith('id', 'worker-1');
  });

  it('rechaza archivos que no sean PDF antes de subirlos', async () => {
    const image = new File(['imagen'], 'contrato.png', { type: 'image/png' });
    await expect(uploadWorkerContract(worker, image)).rejects.toThrow('El archivo debe ser un PDF.');
    expect(upload).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('retira el archivo nuevo si no puede vincularlo al trabajador', async () => {
    upload.mockResolvedValue({ error: null });
    update.mockReturnValue({ eq });
    eq.mockResolvedValue({ error: new Error('sin permiso') });
    remove.mockResolvedValue({ error: null });
    await expect(uploadWorkerContract(worker, pdf)).rejects.toThrow('No se pudo vincular el contrato a este trabajador. Inténtalo otra vez.');
    expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]]);
  });
});
