import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { extractContractFields, type ContractAccessFields } from './contract-fields';

GlobalWorkerOptions.workerSrc = workerUrl;

export interface ReadContractFields extends ContractAccessFields {
  hasText: boolean;
}

/** Lee el PDF localmente en el navegador; no lo envía a otro servicio para extraer datos. */
export async function readContractPdf(file: File): Promise<ReadContractFields> {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
    }
    const text = pages.join('\n');
    return { ...extractContractFields(text), hasText: text.trim().length > 0 };
  } finally {
    await task.destroy();
  }
}
