import { describe, expect, it } from 'vitest';
import { foldText, normalizeCode } from './normalize';

describe('normalize', () => {
  it('normalizeCode trims, collapses spaces and uppercases', () => {
    expect(normalizeCode('  c-12   34 ')).toBe('C-12 34');
  });

  it('foldText strips accents and lowercases', () => {
    expect(foldText('Camión DIÉSEL Ñandú')).toBe('camion diesel nandu');
  });
});
