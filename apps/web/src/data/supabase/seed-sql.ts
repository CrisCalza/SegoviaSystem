import { createSeedData } from '@/data/seed';
import { daysBetween, todayIso } from '@/lib/calendar';

/**
 * Builds supabase/seed.sql from the mock seed (createSeedData), so the development
 * project gets exactly the same sample content as mock mode.
 *
 * - Fixed uuids (derived from the mock ids) so the seed can run more than once.
 * - Dates relative to "today" are written as `public.sv_today() + N`, so they stay
 *   current whenever the seed is loaded (parts in the last 12 months, overdue and
 *   due-soon maintenances). Circulation card expiries are fixed dates, as in the mock.
 * - Every sample vehicle gets is_demo = true. Fleets are real (not demo).
 *
 * Regenerate after changing the mock seed:
 *   pnpm --filter web exec vitest run src/data/supabase/seed-sql.test.ts -u
 */

/** Reference "now" used to turn mock dates into offsets from today. */
export const SEED_REFERENCE_NOW = new Date('2026-11-24T18:00:00Z');

type UuidKind = 'fleet' | 'vehicle' | 'part' | 'maintenance' | 'series';

const UUID_PREFIX: Record<UuidKind, string> = {
  fleet: '10000000',
  vehicle: '20000000',
  part: '30000000',
  maintenance: '40000000',
  series: '50000000',
};

/** Maps mock ids ("veh-1-01") to stable uuids, numbered in order of first appearance per kind. */
export function createUuidMapper() {
  const ids = new Map<string, string>();
  const counters: Record<UuidKind, number> = {
    fleet: 0,
    vehicle: 0,
    part: 0,
    maintenance: 0,
    series: 0,
  };
  return (kind: UuidKind, mockId: string): string => {
    const key = `${kind}:${mockId}`;
    const existing = ids.get(key);
    if (existing) return existing;
    counters[kind] += 1;
    const uuid = `${UUID_PREFIX[kind]}-0000-4000-8000-${counters[kind].toString(16).padStart(12, '0')}`;
    ids.set(key, uuid);
    return uuid;
  };
}

function text(value: string | null): string {
  return value === null ? 'null' : `'${value.replace(/'/g, "''")}'`;
}

function num(value: number | null): string {
  return value === null ? 'null' : String(value);
}

function rows(values: string[][]): string {
  return values.map((cols) => `  (${cols.join(', ')})`).join(',\n');
}

export function buildSeedSql(now: Date = SEED_REFERENCE_NOW): string {
  const seed = createSeedData(now);
  const today = todayIso(now);
  const uuid = createUuidMapper();

  /** A date relative to today in El Salvador, e.g. `public.sv_today() - 9`. */
  const relative = (iso: string | null): string => {
    if (iso === null) return 'null';
    const offset = daysBetween(today, iso);
    if (offset === 0) return 'public.sv_today()';
    return offset > 0 ? `public.sv_today() + ${offset}` : `public.sv_today() - ${-offset}`;
  };

  const fleets = rows(
    seed.fleets.map((f) => [
      text(uuid('fleet', f.id)),
      text(f.name),
      text(f.ownerName),
      text(f.description),
    ]),
  );

  const vehicles = rows(
    seed.vehicles.map((v) => [
      text(uuid('vehicle', v.id)),
      text(uuid('fleet', v.fleetId)),
      text(v.internalCode),
      text(v.plate),
      text(v.vin),
      text(v.brand),
      text(v.model),
      num(v.year),
      text(v.color),
      text(v.type),
      text(v.fuelType),
      num(v.mileageKm),
      text(v.status),
      text(v.notes),
      'true',
      v.circulationCardExpiresOn === null ? 'null' : `date ${text(v.circulationCardExpiresOn)}`,
    ]),
  );

  const parts = rows(
    seed.parts.map((p) => [
      text(uuid('part', p.id)),
      text(uuid('vehicle', p.vehicleId)),
      text(p.name),
      text(p.partNumber),
      text(p.purchasedFrom),
      relative(p.purchasedOn),
      num(p.quantity),
      num(p.unitCostUsd),
      text(p.notes),
    ]),
  );

  const maintenances = rows(
    seed.maintenances.map((m) => [
      text(uuid('maintenance', m.id)),
      text(uuid('vehicle', m.vehicleId)),
      text(uuid('series', m.seriesId)),
      text(m.title),
      text(m.description),
      text(m.status),
      relative(m.scheduledOn),
      m.recurrence ? text(m.recurrence.unit) : 'null',
      m.recurrence ? num(m.recurrence.every) : 'null',
      text(m.notes),
      relative(m.completedOn),
      num(m.mileageKm),
      num(m.costUsd),
      text(m.completionNotes),
    ]),
  );

  return `-- =============================================================================
-- Sample data for the DEVELOPMENT project only (TSGDEV). Never load it in production.
--
-- GENERATED from apps/web/src/data/seed.ts by apps/web/src/data/supabase/seed-sql.ts.
-- Do not edit by hand; regenerate with:
--   pnpm --filter web exec vitest run src/data/supabase/seed-sql.test.ts -u
--
-- Same content as mock mode: "Flota 1" with 19 vehicles and "Flota 2" with 6, plus
-- parts and maintenances. Dates are relative to today in El Salvador (sv_today()).
-- Fleets are real fleets (owners are edited in the app); every vehicle is a sample
-- (is_demo = true) and delete_demo_vehicles() removes them with their parts and
-- maintenances. Fixed uuids + "on conflict do nothing": running it again adds nothing,
-- but it DOES bring back sample vehicles that were deleted, so load it only once.
-- =============================================================================

begin;

insert into public.fleets (id, name, owner_name, description) values
${fleets}
on conflict do nothing;

insert into public.vehicles (
  id, fleet_id, internal_code, plate, vin, brand, model, year, color, type, fuel_type,
  mileage_km, status, notes, is_demo, circulation_card_expires_on
) values
${vehicles}
on conflict do nothing;

insert into public.parts (
  id, vehicle_id, name, part_number, purchased_from, purchase_date, quantity, unit_cost, notes
) values
${parts}
on conflict do nothing;

insert into public.maintenances (
  id, vehicle_id, series_id, title, description, status, scheduled_on,
  recurrence_unit, recurrence_every, notes, completed_on, mileage_km, cost, completion_notes
) values
${maintenances}
on conflict do nothing;

commit;
`;
}
