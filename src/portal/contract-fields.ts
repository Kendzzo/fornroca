import { normalizeDni } from './documents';

export interface ContractAccessFields {
  fullName: string;
  dni: string;
  day: string;
  month: string;
  year: string;
}

const emptyFields = (): ContractAccessFields => ({ fullName: '', dni: '', day: '', month: '', year: '' });

function validDate(day: string, month: string, year: string) {
  const d = Number(day);
  const m = Number(month);
  const y = Number(year);
  if (y < 1900 || y > new Date().getFullYear() || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Propone datos de acceso a partir del texto del contrato; siempre requieren revisión humana. */
export function extractContractFields(text: string): ContractAccessFields {
  const fields = emptyFields();
  const clean = text.replace(/\u00a0/g, ' ').replace(/[\t ]+/g, ' ');
  const documentPattern = '([XYZ]?\\d{7,8}[\\s.-]?[A-Z])';
  const workerDocument = new RegExp(`(?:DNI|NIE)\\s+(?:DEL|DE LA|DEL\\/LA)\\s+TRABAJADOR(?:\\/A)?\\s*[:.]?\\s*${documentPattern}`, 'i').exec(clean);
  const labelledDocument = new RegExp(`(?:DNI|NIE|NIF)\\s*[:.]?\\s*${documentPattern}`, 'i').exec(clean);
  const anyDocument = new RegExp(`\\b${documentPattern}\\b`, 'i').exec(clean);
  const documentMatch = workerDocument ?? labelledDocument ?? anyDocument;
  if (documentMatch) fields.dni = normalizeDni(documentMatch[1]);

  const birth = /(?:FECHA\s+DE\s+NACIMIENTO|DATA\s+DE\s+NAIXEMENT|NACID[OA](?:\/A|\(A\))?(?:\s+EL)?|NASCUT(?:\/A)?(?:\s+EL)?)\s*[:.]?\s*(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{4})/i.exec(clean);
  if (birth && validDate(birth[1], birth[2], birth[3])) {
    fields.day = birth[1].padStart(2, '0');
    fields.month = birth[2].padStart(2, '0');
    fields.year = birth[3];
  }

  const name = /(?:NOMBRE\s+Y\s+APELLIDOS|NOMBRE\s+COMPLETO|NOM\s+I\s+COGNOMS|TRABAJADOR(?:\/A)?|TREBALLADOR(?:\/A)?)\s*[:\-]\s*([^\n,;]{3,100})/i.exec(clean);
  if (name) {
    fields.fullName = name[1].replace(/\s+(?:CON\s+)?(?:DNI|NIE|NIF)\b.*$/i, '').trim();
  }
  return fields;
}
