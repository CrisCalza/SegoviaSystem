import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './test-db';

/**
 * Migration 20261127120000_storage_rollback_own_upload: the uploader may delete their own object
 * of the last hour while no row references it (so a failed record can be undone by an Operario),
 * and nothing else changes. Every attempt is rolled back, so all cases share the fixtures.
 */

let t: TestDb;
const users = {} as Record<
  'admin' | 'manager' | 'operator' | 'driver' | 'observer' | 'inactiveOperator',
  string
>;

const F = crypto.randomUUID();
const V = crypto.randomUUID();
const W = crypto.randomUUID();

const path = {
  own: `${V}/photos/own.jpg`,
  ownOld: `${V}/photos/own-old.jpg`,
  ownReferenced: `${V}/photos/own-referenced.jpg`,
  ownOtherVehicleCard: `${W}/circulation-card/own-w.pdf`,
  ownPlate: `${V}/plate/own-plate.png`,
  ownAttachment: '', // set in beforeAll (needs the part id)
  managers: `${V}/photos/managers.jpg`,
  drivers: `${V}/photos/drivers.jpg`,
  inactives: `${V}/photos/inactives.jpg`,
};
const PART = crypto.randomUUID();

async function addObject(name: string, owner: string, age = '0 minutes') {
  await t.admin(
    `insert into storage.objects (bucket_id, name, owner_id, created_at)
     values ('vehicle-files', $1, $2, now() - $3::interval)`,
    [name, owner, age],
  );
}

async function deleteAs(user: string, name: string) {
  return t.attempt<{ id: string }>(
    'authenticated',
    user,
    `delete from storage.objects where name = $1 returning id`,
    [name],
  );
}

const deleted = (r: Awaited<ReturnType<typeof deleteAs>>) => r.ok && r.affected === 1;

beforeAll(async () => {
  // The per-vehicle parts exist until the last migration of the run drops them.
  t = await createTestDb({ stopBefore: '20261128900000' });
  users.admin = await t.createUser('fleet_admin', true);
  users.manager = await t.createUser('manager', true);
  users.operator = await t.createUser('operator', true);
  users.driver = await t.createUser('driver', true);
  users.observer = await t.createUser('observer', true);
  users.inactiveOperator = await t.createUser('operator', false);

  await t.admin(`insert into public.vehicle_models (brand, model) values ('Isuzu', 'NPR')`);
  await t.admin(`insert into public.fleets (id, name, owner_name) values ($1, 'F', 'Dueño')`, [F]);
  for (const id of [V, W]) {
    await t.admin(
      `insert into public.vehicles (id, fleet_id, internal_code, plate, model_id, year, type, fuel_type, mileage_km)
       values ($1, $2, $3, $4, (select id from public.vehicle_models limit 1), 2022, 'truck', 'diesel', 1000)`,
      [id, F, `T-${id.slice(0, 6)}`, `P-${id.slice(0, 6)}`],
    );
  }
  await t.admin(
    `insert into public.parts_legacy (id, vehicle_id, name, purchased_from, quantity, unit_cost)
     values ($1, $2, 'Filtro', 'Tienda', 1, 10)`,
    [PART, V],
  );
  path.ownAttachment = `${V}/parts/${PART}/own-invoice.pdf`;

  await addObject(path.own, users.operator);
  await addObject(path.ownOld, users.operator, '61 minutes');
  await addObject(path.ownReferenced, users.operator);
  await addObject(path.ownOtherVehicleCard, users.operator);
  await addObject(path.ownPlate, users.operator);
  await addObject(path.ownAttachment, users.operator);
  await addObject(path.managers, users.manager);
  await addObject(path.drivers, users.driver);
  await addObject(path.inactives, users.inactiveOperator);

  // References made by the owner (as a migration or the dashboard would).
  await t.admin(
    `insert into public.vehicle_photos (vehicle_id, storage_path, file_name, mime_type, size_bytes)
     values ($1, $2, 'r.jpg', 'image/jpeg', 10)`,
    [V, path.ownReferenced],
  );
  await t.admin(
    `update public.vehicles set circulation_card_path = $2, circulation_card_file_name = 'c.pdf',
       circulation_card_mime_type = 'application/pdf', circulation_card_size_bytes = 10,
       circulation_card_uploaded_at = now()
     where id = $1`,
    [W, path.ownOtherVehicleCard],
  );
  await t.admin(
    `update public.vehicles set plate_image_path = $2, plate_image_file_name = 'p.png',
       plate_image_mime_type = 'image/png', plate_image_size_bytes = 10, plate_image_uploaded_at = now()
     where id = $1`,
    [V, path.ownPlate],
  );
  await t.admin(
    `insert into public.part_attachments_legacy (part_id, kind, storage_path, file_name, mime_type, size_bytes)
     values ($1, 'invoice', $2, 'i.pdf', 'application/pdf', 10)`,
    [PART, path.ownAttachment],
  );
}, 60_000);

describe('storage: undo your own upload (20261127120000)', () => {
  it('the Operario deletes their own fresh, unreferenced upload', async () => {
    expect(deleted(await deleteAs(users.operator, path.own))).toBe(true);
  });

  it('not an object uploaded by someone else', async () => {
    expect(deleted(await deleteAs(users.operator, path.managers))).toBe(false);
  });

  it('not when a photo row references it', async () => {
    expect(deleted(await deleteAs(users.operator, path.ownReferenced))).toBe(false);
  });

  it('not when another vehicle uses it as its circulation card', async () => {
    expect(deleted(await deleteAs(users.operator, path.ownOtherVehicleCard))).toBe(false);
  });

  it('not when it is a plate image or a part attachment', async () => {
    expect(deleted(await deleteAs(users.operator, path.ownPlate))).toBe(false);
    expect(deleted(await deleteAs(users.operator, path.ownAttachment))).toBe(false);
  });

  it('not after one hour', async () => {
    expect(deleted(await deleteAs(users.operator, path.ownOld))).toBe(false);
  });

  it('not without files.upload (driver, inactive account)', async () => {
    expect(deleted(await deleteAs(users.driver, path.drivers))).toBe(false);
    expect(deleted(await deleteAs(users.inactiveOperator, path.inactives))).toBe(false);
  });

  it('anon cannot use it', async () => {
    const result = await t.attempt(
      'anon',
      users.operator,
      `delete from storage.objects where name = $1 returning id`,
      [path.own],
    );
    expect(result.ok && result.affected === 1).toBe(false);
  });

  it('files.delete still deletes anything, as before', async () => {
    expect(deleted(await deleteAs(users.manager, path.ownReferenced))).toBe(true);
  });

  it('is_file_referenced is not callable by anon and sees every file column', async () => {
    const anon = await t.attempt('anon', null, `select private.is_file_referenced('x')`);
    expect(anon.ok).toBe(false);
    for (const [name, expected] of [
      [path.own, false],
      [path.ownReferenced, true],
      [path.ownOtherVehicleCard, true],
      [path.ownPlate, true],
      [path.ownAttachment, true],
    ] as const) {
      const rows = await t.as<{ r: boolean }>(
        'authenticated',
        users.operator,
        `select private.is_file_referenced($1) as r`,
        [name],
      );
      expect(rows[0]?.r, name).toBe(expected);
    }
  });

  it('can be run twice (before phase B replaces is_file_referenced)', async () => {
    const db = await createTestDb({ stopBefore: '20261127130000' });
    await db.rerunMigrations(['20261127120000']);
    await db.db.close();
  }, 60_000);
});
