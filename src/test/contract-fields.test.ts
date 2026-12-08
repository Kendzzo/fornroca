import { describe, expect, it } from 'vitest';
import { extractContractFields } from '@/portal/contract-fields';

describe('lectura asistida de contratos', () => {
  it('propone nombre, DNI y fecha de nacimiento etiquetados', () => {
    expect(extractContractFields('NOMBRE Y APELLIDOS: Marta Puig Soler\nDNI DEL TRABAJADOR: 12345678Z\nFECHA DE NACIMIENTO: 05/03/1985')).toEqual({
      fullName: 'Marta Puig Soler', dni: '12345678Z', day: '05', month: '03', year: '1985',
    });
  });

  it('normaliza un NIE y una fecha con guiones', () => {
    const fields = extractContractFields('Trabajador/a: Laia Vila Roig\nNIE: X1234567-L\nNacida el 7-11-1992');
    expect(fields).toEqual({ fullName: 'Laia Vila Roig', dni: 'X1234567L', day: '07', month: '11', year: '1992' });
  });

  it('no propone una fecha de nacimiento imposible', () => {
    const fields = extractContractFields('DNI: 12345678Z\nFecha de nacimiento: 31/02/1990');
    expect(fields.day).toBe('');
    expect(fields.month).toBe('');
    expect(fields.year).toBe('');
  });

  it('entiende las etiquetas catalanas sin crear datos ausentes', () => {
    const fields = extractContractFields('Nom i cognoms: Jordi Sala Font\nData de naixement: 14.09.1978');
    expect(fields.fullName).toBe('Jordi Sala Font');
    expect(fields.day).toBe('14');
    expect(fields.month).toBe('09');
    expect(fields.year).toBe('1978');
    expect(fields.dni).toBe('');
  });
});
