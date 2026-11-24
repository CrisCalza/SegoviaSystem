import { describe, expect, it } from 'vitest';
import { initialsOf } from './initials';

describe('initialsOf', () => {
  it('takes the first letters of the first and last words', () => {
    expect(initialsOf('Ana María López')).toBe('AL');
    expect(initialsOf('cristian.calzadilla')).toBe('CC');
  });
  it('handles one word, extra spaces and accents', () => {
    expect(initialsOf('  Óscar  ')).toBe('Ó');
    expect(initialsOf('')).toBe('?');
  });
});
