import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Migration versions (decision 196). 20261128900000_drop_legacy_parts is already applied in
 * TSGDEV with an invalid time (hour 90), chosen so it would sort last; it is never renamed.
 * Every later migration needs a valid timestamp from 20261129000000 on: an ordinary
 * 2026-11-28 timestamp would sort before it and the CLI would refuse it as out of order.
 */
const DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../supabase/migrations');
const KNOWN_INVALID = new Set(['20261128900000']);
const LAST_APPLIED_IN_THE_RUN = '20261128900000';

function isValidTimestamp(version: string): boolean {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(version);
  if (!m) return false;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === mo - 1 &&
    date.getUTCDate() === d &&
    date.getUTCHours() === h &&
    date.getUTCMinutes() === mi &&
    date.getUTCSeconds() === s
  );
}

describe('supabase/migrations versions', () => {
  const versions = readdirSync(DIR)
    .filter((f) => f.endsWith('.sql'))
    .map((f) => f.slice(0, f.indexOf('_')))
    .sort();

  it('are unique, 14 digits, and valid timestamps except the one already applied', () => {
    expect(new Set(versions).size).toBe(versions.length);
    for (const v of versions) {
      expect(v, v).toMatch(/^\d{14}$/);
      if (!KNOWN_INVALID.has(v)) expect(isValidTimestamp(v), v).toBe(true);
    }
  });

  it('nothing new sorts before or right after 20261128900000: new ones start at 20261129000000', () => {
    const lastIndex = versions.indexOf(LAST_APPLIED_IN_THE_RUN);
    expect(lastIndex).toBeGreaterThan(-1);
    for (const v of versions.slice(lastIndex + 1)) {
      expect(v >= '20261129000000', v).toBe(true);
    }
  });
});
