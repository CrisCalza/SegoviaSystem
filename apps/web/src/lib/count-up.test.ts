import { describe, expect, it } from 'vitest';
import { COUNT_UP_MS, countUpValue, easeOutCubic } from './count-up';

describe('count-up', () => {
  it('eases out from 0 to 1', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875);
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(2)).toBe(1);
  });

  it('counts whole numbers from 0 to the target in 600 ms', () => {
    expect(COUNT_UP_MS).toBe(600);
    expect(countUpValue(25, 0)).toBe(0);
    expect(countUpValue(25, 300)).toBe(22);
    expect(countUpValue(25, 600)).toBe(25);
    expect(countUpValue(25, 9999)).toBe(25);
    expect(countUpValue(0, 300)).toBe(0);
  });

  it('never goes down while time passes', () => {
    let last = 0;
    for (let ms = 0; ms <= COUNT_UP_MS; ms += 16) {
      const value = countUpValue(19, ms);
      expect(value).toBeGreaterThanOrEqual(last);
      last = value;
    }
  });
});
