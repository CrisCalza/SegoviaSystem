import { describe, expect, it } from 'vitest';
import { getDueState } from './due';

describe('getDueState', () => {
  const today = new Date(2026, 10, 22);

  it('flags past dates as overdue', () => {
    expect(getDueState('2026-11-21', today)).toBe('overdue');
  });

  it('flags dates within 15 days as upcoming', () => {
    expect(getDueState('2026-11-22', today)).toBe('upcoming');
    expect(getDueState('2026-12-07', today)).toBe('upcoming');
  });

  it('returns ok beyond 15 days', () => {
    expect(getDueState('2026-12-08', today)).toBe('ok');
  });
});
