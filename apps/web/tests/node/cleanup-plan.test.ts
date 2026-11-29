import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CLEANUP_ORDER,
  cleanupSqlBlock,
  deleteInOrder,
} from '../../../../supabase/tests/cleanup-plan.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

/**
 * A fake database with the rules that matter to the cleanup: vehicles_keep_history (a vehicle
 * with work orders, diagnoses or purchases is not deleted) and the restrict keys to parts,
 * employees, catalogs and fleets.
 */
function fakeDatabase() {
  const rows = new Map<string, Map<string, Record<string, string | null>>>([
    ['fleets', new Map([['f1', {}]])],
    ['vehicle_models', new Map([['m1', {}]])],
    ['employees', new Map([['e1', {}]])],
    ['parts', new Map([['p1', {}]])],
    ['vehicles', new Map([['v1', { fleet_id: 'f1', model_id: 'm1' }]])],
    ['work_orders', new Map([['w1', { vehicle_id: 'v1', mechanic_id: 'e1', part_id: 'p1' }]])],
    ['diagnoses', new Map([['d1', { vehicle_id: 'v1', reported_by: 'e1' }]])],
    ['purchase_orders', new Map([['o1', { vehicle_id: 'v1', buyer_id: 'e1', part_id: 'p1' }]])],
  ]);
  const referenced = (table: string, id: string) => {
    const refs: Record<string, Array<[string, string]>> = {
      vehicles: [
        ['work_orders', 'vehicle_id'],
        ['diagnoses', 'vehicle_id'],
        ['purchase_orders', 'vehicle_id'],
      ],
      employees: [
        ['work_orders', 'mechanic_id'],
        ['diagnoses', 'reported_by'],
        ['purchase_orders', 'buyer_id'],
      ],
      parts: [
        ['work_orders', 'part_id'],
        ['purchase_orders', 'part_id'],
      ],
      fleets: [['vehicles', 'fleet_id']],
      vehicle_models: [['vehicles', 'model_id']],
    };
    return (refs[table] ?? []).some(([t, column]) =>
      [...(rows.get(t)?.values() ?? [])].some((r) => r[column] === id),
    );
  };
  const errors: string[] = [];
  const remove = async (table: string, ids: string[]) => {
    const failed: string[] = [];
    for (const id of ids) {
      if (referenced(table, id)) {
        errors.push(table === 'vehicles' ? 'vehicle_has_history' : `${table}: restrict`);
        failed.push(id);
      } else rows.get(table)?.delete(id);
    }
    return failed;
  };
  return { rows, remove, errors };
}

const everything = () =>
  new Map([
    ['vehicles', ['v1']],
    ['fleets', ['f1']],
    ['employees', ['e1']],
    ['vehicle_models', ['m1']],
    ['parts', ['p1']],
    ['work_orders', ['w1']],
    ['diagnoses', ['d1']],
    ['purchase_orders', ['o1']],
  ]);

describe('cleanup order (cleanup-plan.mjs)', () => {
  it('respects vehicle_has_history: nothing is refused, nothing is left, on the first pass', async () => {
    const db = fakeDatabase();
    const left = await deleteInOrder(everything(), db.remove);
    expect(db.errors).toEqual([]);
    expect(left.size).toBe(0);
    expect([...db.rows.values()].every((t) => t.size === 0)).toBe(true);
  });

  it('the old order (vehicles first) was refused; the retry still removes what it can', async () => {
    const db = fakeDatabase();
    const oldOrder = ['vehicles', 'work_orders', 'diagnoses', 'purchase_orders'];
    for (const table of oldOrder) await db.remove(table, everything().get(table) ?? []);
    expect(db.errors).toContain('vehicle_has_history');
    // With the shared order and its retry, the vehicle left behind goes too.
    const left = await deleteInOrder(new Map([['vehicles', ['v1']]]), db.remove);
    expect(left.size).toBe(0);
  });

  it('both scripts use it: documents, then vehicles, then phase B, people, catalogs, fleets', () => {
    expect(CLEANUP_ORDER.slice(0, 4)).toEqual([
      'work_orders',
      'diagnoses',
      'purchase_orders',
      'vehicles',
    ]);
    expect(CLEANUP_ORDER.at(-1)).toBe('fleets');
    const security = readFileSync(resolve(ROOT, 'supabase/tests/security-check.mjs'), 'utf8');
    const cleanup = security.slice(security.indexOf('async function adminCleanup'));
    expect(cleanup.indexOf('cleanupPhaseDocuments(')).toBeGreaterThan(-1);
    expect(cleanup.indexOf('cleanupPhaseDocuments(')).toBeLessThan(
      cleanup.indexOf("purge(client, actor, 'vehicles'"),
    );
    expect(cleanup.indexOf("purge(client, actor, 'vehicles'")).toBeLessThan(
      cleanup.indexOf('cleanupPhaseCatalog('),
    );
    const runner = readFileSync(resolve(ROOT, 'supabase/tests/contract-runner.mjs'), 'utf8');
    expect(runner).toContain('const PURGE_ORDER = CLEANUP_ORDER;');
  });

  it('the SQL block: one transaction, the check of the other rows first, then the order', () => {
    const block = cleanupSqlBlock({
      title: 'Restos',
      rowsByTable: new Map([
        ['vehicles', ['00000000-0000-4000-8000-000000000001']],
        ['work_orders', ['00000000-0000-4000-8000-000000000002']],
      ]),
      baseline: { vehicles: 25, work_orders: 4 },
    });
    expect(block.indexOf('begin;')).toBeLessThan(block.indexOf('raise exception'));
    expect(block).toContain("if n <> 25 then raise exception 'vehicles:");
    expect(block.indexOf('delete from public.work_orders')).toBeLessThan(
      block.indexOf('delete from public.vehicles'),
    );
    expect(block.trimEnd()).toContain('commit;');
  });
});
