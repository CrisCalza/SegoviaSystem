import { describe, expect, it } from 'vitest';
import { createSeedData } from '@/data/seed';
import { buildSeedSql, createUuidMapper, SEED_REFERENCE_NOW } from './seed-sql';

describe('supabase/seed.sql', () => {
  it('is generated from the mock seed (run with -u after changing data/seed.ts)', async () => {
    await expect(buildSeedSql()).toMatchFileSnapshot('../../../../../supabase/seed.sql');
  });

  it('has the same content as the mock: 2 fleets, 25 demo vehicles, the catalog and maintenances', () => {
    const sql = buildSeedSql();
    const seed = createSeedData(SEED_REFERENCE_NOW);
    expect(seed.vehicles).toHaveLength(25);
    for (const v of seed.vehicles) expect(sql).toContain(`'${v.plate}'`);
    expect(sql.match(/'Flota [12]'/g)).toHaveLength(2);
    // One "true" (is_demo) per vehicle row.
    expect(sql.match(/, true, (date '|null)/g)).toHaveLength(25);
    const ids = createUuidMapper();
    for (const p of seed.parts) expect(sql).toContain(ids('part', p.id));
    for (const m of seed.maintenances) expect(sql).toContain(ids('maintenance', m.id));
  });

  it('writes dates relative to today in El Salvador', () => {
    const sql = buildSeedSql();
    expect(sql).toContain('public.sv_today() - 9'); // veh-1-02 overdue
    expect(sql).toContain('public.sv_today() + 3'); // veh-1-01 due soon
    // The only fixed dates are the 25 circulation card expiries (fixed in the mock too).
    expect(sql.match(/'\d{4}-\d{2}-\d{2}'/g)).toHaveLength(25);
    for (const s of createSeedData(SEED_REFERENCE_NOW).suppliers) expect(sql).toContain(s.name);
    expect(sql.match(/date '\d{4}-\d{2}-\d{2}'/g)).toHaveLength(25);
  });
});
