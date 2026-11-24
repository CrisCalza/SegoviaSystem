import { describe, expect, it } from 'vitest';
import {
  ENTRY_WINDOW_MS,
  MAX_STAGGERED,
  staggerDelayMs,
  staggerIndex,
  staggerStyle,
} from './motion';

describe('stagger', () => {
  it('spaces items 40 ms apart and caps at 8 staggered items', () => {
    expect(MAX_STAGGERED).toBe(8);
    expect([0, 1, 2, 7, 8, 30].map(staggerDelayMs)).toEqual([0, 40, 80, 280, 280, 280]);
    expect(staggerIndex(-3)).toBe(0);
    expect(staggerStyle(12)).toEqual({ '--i': 7 });
  });

  it('a whole entry lasts 240 ms plus seven 40 ms steps', () => {
    expect(ENTRY_WINDOW_MS).toBe(520);
  });
});
