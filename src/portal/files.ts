import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export const MAX_FILE_SIZE_MB = 20;

export function validateFile(file: File, pdfOnly = false) {
  if (pdfOnly && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return 'El archivo debe ser un PDF.';
  }
  if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return `El archivo es demasiado grande. El máximo es ${MAX_FILE_SIZE_MB} MB.`;
  }
  return null;
}

export function safeFileName(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]/g, '-');
}

export async function openPrivateFile(path: string, bucket: 'worker-files' | 'portal-documents' = 'worker-files') {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 600);
  if (error || !data?.signedUrl) {
    toast.error('No se pudo abrir el archivo. Inténtalo otra vez.');
    return;
  }
  const opened = window.open(data.signedUrl, '_blank');
  if (opened) opened.opener = null;
  else toast.error('Permite las ventanas emergentes para abrir el documento.');
}
