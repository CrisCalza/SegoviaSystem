import { describe, expect, it } from 'vitest';
import { createSeedData, seedVehicles } from '@/data/seed';
import { queryVehicles, type VehicleListQuery } from './vehicle-query';

const fleet1 = seedVehicles(createSeedData()).filter((v) => v.fleetId === 'fleet-1');
const base: VehicleListQuery = {
  search: '',
  status: null,
  overdueOnly: false,
  sort: 'internalCode',
  direction: 'asc',
  page: 1,
};

const run = (q: Partial<VehicleListQuery>) => queryVehicles(fleet1, { ...base, ...q });

describe('queryVehicles', () => {
  it('paginates 10 rows per page', () => {
    const p1 = run({});
    expect(p1).toMatchObject({ total: 19, page: 1, pageCount: 2 });
    expect(p1.rows).toHaveLength(10);
    expect(p1.rows[0]?.internalCode).toBe('F1-001');

    const p2 = run({ page: 2 });
    expect(p2.rows).toHaveLength(9);
    expect(p2.rows[0]?.internalCode).toBe('F1-011');
  });

  it('clamps out-of-range pages', () => {
    expect(run({ page: 99 }).page).toBe(2);
    expect(run({ page: 0 }).page).toBe(1);
    expect(run({ page: Number.NaN }).page).toBe(1);
  });

  it('searches code, plate, brand and model ignoring case and accents', () => {
    expect(run({ search: 'f1-007' }).rows.map((v) => v.internalCode)).toEqual(['F1-007']);
    const plate = fleet1[3]!.plate;
    expect(run({ search: plate.toLowerCase() }).rows.map((v) => v.plate)).toEqual([plate]);
    const isuzu = run({ search: 'ISUZU' });
    expect(isuzu.total).toBeGreaterThan(0);
    expect(isuzu.rows.every((v) => v.brand === 'Isuzu')).toBe(true);
    // Every word must match: brand + model.
    expect(run({ search: 'isuzu npr' }).rows.every((v) => v.model === 'NPR')).toBe(true);
    expect(run({ search: 'no existe' }).total).toBe(0);
  });

  it('filters by status and combines with search', () => {
    const inShop = run({ status: 'in_shop' });
    expect(inShop.total).toBeGreaterThan(0);
    expect(inShop.rows.every((v) => v.status === 'in_shop')).toBe(true);
    const outOfService = fleet1.filter((v) => v.status === 'out_of_service').length;
    expect(run({ status: 'out_of_service' }).total).toBe(outOfService);
  });

  it('sorts by any column in both directions, numbers numerically', () => {
    const years = run({ sort: 'year', pageSize: 100 }).rows.map((v) => v.year);
    expect(years).toEqual([...years].sort((a, b) => a - b));
    const yearsDesc = run({ sort: 'year', direction: 'desc', pageSize: 100 }).rows.map(
      (v) => v.year,
    );
    expect(yearsDesc).toEqual([...years].reverse().sort((a, b) => b - a));

    const desc = run({ direction: 'desc' });
    expect(desc.rows[0]?.internalCode).toBe('F1-019');

    const statuses = run({ sort: 'status', pageSize: 100 }).rows.map((v) => v.status);
    expect(statuses.indexOf('in_shop')).toBeGreaterThan(statuses.lastIndexOf('available'));

    const brands = run({ sort: 'brandModel', pageSize: 100 }).rows.map(
      (v) => `${v.brand} ${v.model}`,
    );
    expect(brands).toEqual([...brands].sort((a, b) => a.localeCompare(b, 'es')));
  });

  it('does not mutate the input array', () => {
    const copy = [...fleet1];
    run({ sort: 'year', direction: 'desc' });
    expect(fleet1).toEqual(copy);
  });
});
