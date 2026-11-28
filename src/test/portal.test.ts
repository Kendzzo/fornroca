import { describe, it, expect } from 'vitest';
import { birthCode, normalizeDni, PORTAL_DOCUMENTS } from '@/portal/documents';

describe('portal treballadors', () => {
  it('master date 00/00/00 becomes 000000', () => {
    expect(birthCode('00', '00', '00')).toBe('000000');
  });
  it('four-digit year keeps last two digits', () => {
    expect(birthCode('5', '3', '1985')).toBe('050385');
  });
  it('DNI is normalised to uppercase without spaces', () => {
    expect(normalizeDni(' 40366886 t ')).toBe('40366886T');
  });
  it('five mandatory documents', () => {
    expect(PORTAL_DOCUMENTS.map((d) => d.key)).toEqual(['carnet', 'manual', 'cameras', 'medical', 'rotation']);
  });
});
