import { beforeAll, describe, expect, it } from 'vitest';
import { ROLE_CAPABILITIES } from '@/domain/permissions';
import { createTestDb, type AttemptResult, type TestDb } from './test-db';

/**
 * supabase/tests/expected-capabilities.json: the matrix the security check expects in TSGDEV.
 * Each phase that adds capabilities updates it together with its migrations and permissions.ts.
 */
const EXPECTED_FILE = import.meta.glob<string>(
  '../../../../../supabase/tests/expected-capabilities.json',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);
const EXPECTED_MATRIX = JSON.parse(Object.values(EXPECTED_FILE)[0] ?? '{}') as Record<
  string,
  string[]
>;
const sorted = (list: readonly string[] | undefined) => [...(list ?? [])].sort();

/**
 * Roles and capabilities (migration 20261125120000): the whole permission matrix by role and
 * operation, the Operario limits (files, odometer), the Storage queue rules, and user
 * management with its protections. Every attempt runs in a transaction that is rolled back,
 * so all cells start from the same fixtures.
 */

type Role = 'admin' | 'manager' | 'operator';
const ROLES: Role[] = ['admin', 'manager', 'operator'];

let t: TestDb;
const users = {} as Record<Role | 'driver' | 'observer' | 'inactiveManager', string>;

// Fixtures (created as the owner, committed).
const F = crypto.randomUUID(); // fleet with vehicles
const E = crypto.randomUUID(); // empty fleet
const V = crypto.randomUUID(); // vehicle with card, plate, photo, part, attachment, maintenance
const W = crypto.randomUUID(); // another vehicle with its own card
const P = crypto.randomUUID(); // part of V
const A = crypto.randomUUID(); // attachment of P
const PH = crypto.randomUUID(); // photo of V (primary)
const PH2 = crypto.randomUUID(); // second photo of V
const M = crypto.randomUUID(); // scheduled maintenance of V

const path = {
  card: `${V}/circulation-card/card.pdf`,
  newCard: `${V}/circulation-card/new.pdf`,
  plate: `${V}/plate/plate.png`,
  photo: `${V}/photos/one.jpg`,
  photo2: `${V}/photos/two.jpg`,
  newPhoto: `${V}/photos/new.jpg`,
  attachment: `${V}/parts/${P}/invoice.pdf`,
  newAttachment: `${V}/parts/${P}/new.pdf`,
  otherCard: `${W}/circulation-card/w.pdf`,
  loose: `${V}/photos/loose.jpg`, // uploaded, referenced by nothing
};

const CARD_META = `circulation_card_file_name = 'c.pdf', circulation_card_mime_type = 'application/pdf',
  circulation_card_size_bytes = 10, circulation_card_uploaded_at = now()`;

function denied(result: AttemptResult<unknown>): boolean {
  return !result.ok || result.affected === 0;
}

function allowedRoles(results: Record<Role, AttemptResult<unknown>>): Role[] {
  return ROLES.filter((role) => !denied(results[role]));
}

async function asEachRole(sql: string, params: unknown[] = []) {
  const results = {} as Record<Role, AttemptResult<unknown>>;
  for (const role of ROLES)
    results[role] = await t.attempt('authenticated', users[role], sql, params);
  return results;
}

async function objectExists(name: string): Promise<boolean> {
  const rows = await t.admin(`select 1 from storage.objects where name = $1`, [name]);
  return rows.length === 1;
}

beforeAll(async () => {
  // The per-vehicle parts exist until the last migration of the run drops them.
  t = await createTestDb({ stopBefore: '20261128900000' });
  users.admin = await t.createUser('fleet_admin', true);
  users.manager = await t.createUser('manager', true);
  users.operator = await t.createUser('operator', true);
  users.driver = await t.createUser('driver', true);
  users.observer = await t.createUser('observer', true);
  users.inactiveManager = await t.createUser('manager', false);

  await t.admin(`insert into public.vehicle_models (brand, model) values ('Isuzu', 'NPR')`);
  await t.admin(
    `insert into public.fleets (id, name, owner_name) values ($1, 'F', 'Dueño'), ($2, 'E', 'Dueño')`,
    [F, E],
  );
  for (const id of [V, W]) {
    await t.admin(
      `insert into public.vehicles (id, fleet_id, internal_code, plate, model_id, year, type, fuel_type, mileage_km)
       values ($1, $2, $3, $4, (select id from public.vehicle_models order by brand, model limit 1), 2022, 'truck', 'diesel', 1000)`,
      [id, F, `T-${id.slice(0, 6)}`, `P-${id.slice(0, 6)}`],
    );
  }
  for (const name of Object.values(path).filter((p) => p !== path.newAttachment)) {
    await t.admin(`insert into storage.objects (bucket_id, name) values ('vehicle-files', $1)`, [
      name,
    ]);
  }
  await t.admin(
    `update public.vehicles set circulation_card_path = $2, ${CARD_META},
       plate_image_path = $3, plate_image_file_name = 'p.png', plate_image_mime_type = 'image/png',
       plate_image_size_bytes = 10, plate_image_uploaded_at = now()
     where id = $1`,
    [V, path.card, path.plate],
  );
  await t.admin(
    `update public.vehicles set circulation_card_path = $2, ${CARD_META} where id = $1`,
    [W, path.otherCard],
  );
  await t.admin(
    `insert into public.vehicle_photos (id, vehicle_id, storage_path, file_name, mime_type, size_bytes)
     values ($1, $3, $4, 'one.jpg', 'image/jpeg', 10), ($2, $3, $5, 'two.jpg', 'image/jpeg', 10)`,
    [PH, PH2, V, path.photo, path.photo2],
  );
  await t.admin(
    `insert into public.parts_legacy (id, vehicle_id, name, purchased_from, quantity, unit_cost)
     values ($1, $2, 'Filtro', 'Tienda', 1, 10)`,
    [P, V],
  );
  await t.admin(
    `insert into public.part_attachments_legacy (id, part_id, kind, storage_path, file_name, mime_type, size_bytes)
     values ($1, $2, 'invoice', $3, 'invoice.pdf', 'application/pdf', 10)`,
    [A, P, path.attachment],
  );
  await t.admin(
    `insert into public.maintenances (id, vehicle_id, title, scheduled_on, recurrence_unit, recurrence_every)
     values ($1, $2, 'Aceite', public.sv_today(), 'months', 3)`,
    [M, V],
  );
  await t.admin(`delete from public.storage_deletions`);
}, 60_000);

describe('capabilities', () => {
  it('my_capabilities follows the matrix; inactive, driver and observer get none', async () => {
    const caps = async (user: string) =>
      (
        await t.as<{ c: string }>('authenticated', user, `select c from public.my_capabilities() c`)
      ).map((r) => r.c);
    expect(await caps(users.admin)).toEqual(sorted(EXPECTED_MATRIX.fleet_admin));
    expect(await caps(users.manager)).toEqual(sorted(EXPECTED_MATRIX.manager));
    expect(await caps(users.operator)).toEqual(sorted(EXPECTED_MATRIX.operator));
    const operations = await t.createUser('operations', true); // older reserved value
    for (const user of [users.driver, users.observer, users.inactiveManager, operations]) {
      expect(await caps(user)).toEqual([]);
      expect(await t.as('authenticated', user, `select * from public.vehicles`)).toEqual([]);
    }
  });

  it('the migrations, domain/permissions.ts and expected-capabilities.json hold the same matrix', async () => {
    const pairs = (matrix: Record<string, readonly string[]>) =>
      Object.entries(matrix)
        .flatMap(([role, caps]) => caps.map((capability) => `${role} ${capability}`))
        .sort();
    const fromMigrations = (
      await t.admin<{ role: string; capability: string }>(
        `select role, capability from public.role_capabilities`,
      )
    )
      .map((r) => `${r.role} ${r.capability}`)
      .sort();
    // Same roles in the three sources (reserved roles included, with no capabilities).
    expect(Object.keys(EXPECTED_MATRIX).sort()).toEqual(Object.keys(ROLE_CAPABILITIES).sort());
    expect(fromMigrations).toEqual(pairs(EXPECTED_MATRIX));
    expect(pairs(ROLE_CAPABILITIES)).toEqual(pairs(EXPECTED_MATRIX));
  });

  it('role_capabilities is readable with data.read and not writable through the API', async () => {
    for (const role of ROLES) {
      expect(
        (await t.as('authenticated', users[role], `select * from public.role_capabilities`)).length,
      ).toBe(Object.values(EXPECTED_MATRIX).flat().length);
      const write = await t.attempt(
        'authenticated',
        users[role],
        `insert into public.role_capabilities values ('operator', 'users.manage')`,
      );
      expect(write.ok ? 'written' : write.error).toMatch(/permission denied/);
    }
    expect(
      await t.as('authenticated', users.driver, `select * from public.role_capabilities`),
    ).toEqual([]);
  });
});

describe('permission matrix by role and operation', () => {
  const cases: Array<[string, string, unknown[], Role[]]> = [
    // Fleets: Admin only.
    [
      'fleets: create',
      `insert into public.fleets (name, owner_name) values ('Z', 'Z') returning id`,
      [],
      ['admin'],
    ],
    [
      'fleets: edit',
      `update public.fleets set description = 'x' where id = $1 returning id`,
      [F],
      ['admin'],
    ],
    ['fleets: delete', `delete from public.fleets where id = $1 returning id`, [E], ['admin']],
    // Vehicles: Admin and Jefatura.
    [
      'vehicles: create',
      `insert into public.vehicles (fleet_id, internal_code, plate, model_id, year, type, fuel_type)
       values ($1, 'NEW-1', 'NEW-1', (select id from public.vehicle_models order by brand, model limit 1), 2022, 'truck', 'diesel') returning id`,
      [F],
      ['admin', 'manager'],
    ],
    [
      'vehicles: edit data',
      `update public.vehicles set color = 'Gris' where id = $1 returning id`,
      [V],
      ['admin', 'manager'],
    ],
    [
      'vehicles: edit odometer directly',
      `update public.vehicles set mileage_km = 5000 where id = $1 returning id`,
      [V],
      ['admin', 'manager'],
    ],
    [
      'vehicles: delete',
      `delete from public.vehicles where id = $1 returning id`,
      [V],
      ['admin', 'manager'],
    ],
    // Card / plate: replacing is editing (everyone), removing is deleting.
    [
      'card: replace with an uploaded file of this vehicle',
      `update public.vehicles set circulation_card_path = $2, ${CARD_META} where id = $1 returning id`,
      [V, path.newCard],
      ['admin', 'manager', 'operator'],
    ],
    [
      'card: change only the expiry date',
      `update public.vehicles set circulation_card_expires_on = public.sv_today() + 30 where id = $1 returning id`,
      [V],
      ['admin', 'manager', 'operator'],
    ],
    [
      'card: remove',
      `update public.vehicles set circulation_card_path = null, circulation_card_file_name = null,
         circulation_card_mime_type = null, circulation_card_size_bytes = null, circulation_card_uploaded_at = null
       where id = $1 returning id`,
      [V],
      ['admin', 'manager'],
    ],
    [
      'card: point to another vehicle’s file',
      `update public.vehicles set circulation_card_path = $2, ${CARD_META} where id = $1 returning id`,
      [V, path.otherCard],
      [],
    ],
    [
      'card: point to a file that was never uploaded',
      `update public.vehicles set circulation_card_path = $2, ${CARD_META} where id = $1 returning id`,
      [V, `${V}/circulation-card/missing.pdf`],
      [],
    ],
    // Parts: create and edit everyone, delete Admin and Jefatura.
    [
      'parts: create',
      `insert into public.parts_legacy (vehicle_id, name, purchased_from, quantity) values ($1, 'X', 'Y', 1) returning id`,
      [V],
      ['admin', 'manager', 'operator'],
    ],
    [
      'parts: edit (prices included)',
      `update public.parts_legacy set unit_cost = 99 where id = $1 returning id`,
      [P],
      ['admin', 'manager', 'operator'],
    ],
    [
      'parts: delete',
      `delete from public.parts_legacy where id = $1 returning id`,
      [P],
      ['admin', 'manager'],
    ],
    // Attachments: add everyone, change kind everyone, path immutable, remove Admin and Jefatura.
    [
      // Upload and reference in the same (rolled-back) transaction.
      'attachments: add an uploaded file',
      `with up as (insert into storage.objects (bucket_id, name) values ('vehicle-files', $2) returning name)
       insert into public.part_attachments_legacy (part_id, kind, storage_path, file_name, mime_type, size_bytes)
       select $1, 'other', up.name, 'new.pdf', 'application/pdf', 10 from up returning id`,
      [P, path.newAttachment],
      ['admin', 'manager', 'operator'],
    ],
    [
      'attachments: change kind',
      `update public.part_attachments_legacy set kind = 'other' where id = $1 returning id`,
      [A],
      ['admin', 'manager', 'operator'],
    ],
    [
      'attachments: change storage_path',
      `update public.part_attachments_legacy set storage_path = $2 where id = $1 returning id`,
      [A, path.loose],
      [],
    ],
    [
      'attachments: change file name',
      `update public.part_attachments_legacy set file_name = 'x.pdf' where id = $1 returning id`,
      [A],
      [],
    ],
    [
      'attachments: remove',
      `delete from public.part_attachments_legacy where id = $1 returning id`,
      [A],
      ['admin', 'manager'],
    ],
    // Photos: add and mark primary everyone, path immutable, remove Admin and Jefatura.
    [
      'photos: add an uploaded file',
      `insert into public.vehicle_photos (vehicle_id, storage_path, file_name, mime_type, size_bytes)
       values ($1, $2, 'new.jpg', 'image/jpeg', 10) returning id`,
      [V, path.newPhoto],
      ['admin', 'manager', 'operator'],
    ],
    [
      'photos: mark primary',
      `select public.set_primary_vehicle_photo($1) as id`,
      [PH2],
      ['admin', 'manager', 'operator'],
    ],
    [
      'photos: change storage_path',
      `update public.vehicle_photos set storage_path = $2 where id = $1 returning id`,
      [PH, path.loose],
      [],
    ],
    [
      'photos: remove (table)',
      `delete from public.vehicle_photos where id = $1 returning id`,
      [PH],
      ['admin', 'manager'],
    ],
    [
      'photos: remove (RPC)',
      `select public.remove_vehicle_photo($1) as path`,
      [PH],
      ['admin', 'manager'],
    ],
    // Maintenances: create, edit, complete, cancel everyone; delete Admin and Jefatura.
    [
      'maintenances: schedule',
      `insert into public.maintenances (vehicle_id, title, scheduled_on) values ($1, 'X', public.sv_today()) returning id`,
      [V],
      ['admin', 'manager', 'operator'],
    ],
    [
      'maintenances: edit',
      `update public.maintenances set title = 'Y' where id = $1 returning id`,
      [M],
      ['admin', 'manager', 'operator'],
    ],
    [
      'maintenances: cancel',
      `update public.maintenances set status = 'cancelled' where id = $1 returning id`,
      [M],
      ['admin', 'manager', 'operator'],
    ],
    [
      'maintenances: complete (with odometer)',
      `select public.complete_maintenance($1, public.sv_today(), 2000, 50, null, public.sv_today() + 90) as r`,
      [M],
      ['admin', 'manager', 'operator'],
    ],
    [
      'maintenances: delete',
      `delete from public.maintenances where id = $1 returning id`,
      [M],
      ['admin', 'manager'],
    ],
    // Storage.
    [
      'storage: upload to a valid folder',
      `insert into storage.objects (bucket_id, name) values ('vehicle-files', $1) returning id`,
      [`${V}/photos/upload.jpg`],
      ['admin', 'manager', 'operator'],
    ],
    [
      'storage: delete a file that is not queued',
      `delete from storage.objects where name = $1 returning id`,
      [path.loose],
      ['admin', 'manager'],
    ],
    [
      'storage: overwrite / move a file',
      `update storage.objects set name = $2 where name = $1 returning id`,
      [path.loose, `${V}/photos/moved.jpg`],
      ['admin', 'manager'],
    ],
    // Sample data and users: Admin only.
    ['demo: count sample vehicles', `select public.demo_vehicle_count() as n`, [], ['admin']],
    ['demo: delete sample vehicles', `select public.delete_demo_vehicles() as n`, [], ['admin']],
    ['users: list', `select * from public.list_users()`, [], ['admin']],
  ];

  it.each(cases)('%s', async (_name, sql, params, expected) => {
    const results = await asEachRole(sql, params);
    expect(allowedRoles(results), JSON.stringify(results)).toEqual(expected);
    // Reserved and inactive accounts are always denied.
    for (const user of [users.driver, users.observer, users.inactiveManager]) {
      expect(denied(await t.attempt('authenticated', user, sql, params))).toBe(true);
    }
  });
});

describe('Operario limits', () => {
  const op = <T>(sql: string, params: unknown[] = []) =>
    t.attempt<T>('authenticated', users.operator, sql, params);

  it('cannot re-point a photo or attachment to push another file into the deletion queue', async () => {
    for (const sql of [
      `update public.vehicle_photos set storage_path = $2 where id = $1`,
      `update public.part_attachments_legacy set storage_path = $2 where id = $1`,
    ]) {
      const result = await op(sql, [sql.includes('photos') ? PH : A, path.otherCard]);
      expect(result.ok ? 'updated' : result.error).toMatch(/permission denied/);
    }
    const insert = await op(`insert into public.storage_deletions (storage_path) values ($1)`, [
      path.otherCard,
    ]);
    expect(insert.ok ? 'inserted' : insert.error).toMatch(/permission denied/);
    expect(await t.admin(`select * from public.storage_deletions`)).toEqual([]);
  });

  it('cannot point the card to another vehicle’s file, nor delete that file through it', async () => {
    await t.db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [users.operator]);
      await tx.exec(`set local role authenticated`);
      await expect(
        tx.query(
          `update public.vehicles set circulation_card_path = $2, ${CARD_META} where id = $1`,
          [V, path.otherCard],
        ),
      ).rejects.toThrow(/file_path_outside_folder|vehicles_circulation_card_file/);
      await tx.rollback();
    });
    const del = await op(`delete from storage.objects where name = $1 returning id`, [
      path.otherCard,
    ]);
    expect(denied(del)).toBe(true);
    expect(await objectExists(path.otherCard)).toBe(true);
    expect(await t.admin(`select * from public.storage_deletions`)).toEqual([]);
  });

  it('replaces the card: the old file is queued, then the Operario can remove it and drain the queue', async () => {
    const result = await t.db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [users.operator]);
      await tx.exec(`set local role authenticated`);
      await tx.query(
        `update public.vehicles set circulation_card_path = $2, ${CARD_META} where id = $1`,
        [V, path.newCard],
      );
      const queued = (
        await tx.query<{ storage_path: string }>(
          `select storage_path from public.storage_deletions`,
        )
      ).rows;
      // The queue row cannot go before its object is gone.
      const early = await tx.query(`delete from public.storage_deletions returning id`);
      const removed = await tx.query(`delete from storage.objects where name = $1 returning id`, [
        path.card,
      ]);
      const drained = await tx.query(`delete from public.storage_deletions returning id`);
      // A queued path can never be referenced again.
      let reuse = 'accepted';
      try {
        await tx.query('savepoint s');
        await tx.query(`update public.vehicles set plate_image_path = $2 where id = $1`, [
          V,
          path.card,
        ]);
      } catch (error) {
        reuse = error instanceof Error ? error.message : String(error);
        await tx.query('rollback to savepoint s');
      }
      await tx.rollback();
      return {
        queued: queued.map((q) => q.storage_path),
        early: early.rows.length,
        removed: removed.rows.length,
        drained: drained.rows.length,
        reuse,
      };
    });
    expect(result).toMatchObject({ queued: [path.card], early: 0, removed: 1, drained: 1 });
    expect(result.reuse).not.toBe('accepted');
  });

  it('cannot reference a file already queued for deletion', async () => {
    await t.admin(`insert into public.storage_deletions (storage_path) values ($1)`, [path.loose]);
    const photo = await op(
      `insert into public.vehicle_photos (vehicle_id, storage_path, file_name, mime_type, size_bytes)
       values ($1, $2, 'loose.jpg', 'image/jpeg', 10)`,
      [V, path.loose],
    );
    expect(photo.ok ? 'inserted' : photo.error).toMatch(/file_queued_for_deletion/);
    await t.admin(`delete from public.storage_deletions`);
  });

  it('odometer: a direct update is denied, completing a maintenance raises it', async () => {
    const direct = await op(
      `update public.vehicles set mileage_km = 9000 where id = $1 returning id`,
      [V],
    );
    expect(direct.ok ? 'updated' : direct.error).toMatch(/not_authorized/);

    const done = await op<{ r: { odometer: { previous_km: number; new_km: number } | null } }>(
      `select public.complete_maintenance($1, public.sv_today(), 2500) as r`,
      [M],
    );
    expect(done.ok && done.rows[0]?.r.odometer).toEqual({ previous_km: 1000, new_km: 2500 });

    // The definer helper only raises the odometer and needs maintenances.edit.
    const lower = await op<{ r: unknown }>(`select private.bump_vehicle_odometer($1, 10) as r`, [
      V,
    ]);
    expect(lower.ok && lower.rows[0]?.r).toBeNull();
    const byDriver = await t.attempt(
      'authenticated',
      users.driver,
      `select private.bump_vehicle_odometer($1, 99999)`,
      [V],
    );
    expect(byDriver.ok ? 'ran' : byDriver.error).toMatch(/not_authorized/);
    const byAnon = await t.attempt(
      'anon',
      null,
      `select private.bump_vehicle_odometer($1, 99999)`,
      [V],
    );
    expect(byAnon.ok ? 'ran' : byAnon.error).toMatch(/permission denied/);
  });

  it('the guard does not trust session settings: only the executing role matters', async () => {
    const forged = await t.db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [users.operator]);
      await tx.exec(`set local role authenticated`);
      // Settings a client could try to forge change nothing.
      await tx.query(
        `select set_config('app.bypass', 'on', true), set_config('app.role', 'postgres', true)`,
      );
      let outcome = 'updated';
      try {
        await tx.query(`update public.vehicles set color = 'Gris' where id = $1`, [V]);
      } catch (error) {
        outcome = error instanceof Error ? error.message : String(error);
      }
      await tx.rollback();
      return outcome;
    });
    expect(forged).toMatch(/not_authorized/);
    // (Switching to another role is impossible through the API: PostgREST runs requests as
    // "authenticated" and never executes client SQL. PGlite's session user is a superuser,
    // so that part cannot be reproduced here; the executing role is what the guard checks.)
  });
});

describe('user management', () => {
  async function call(user: string, sql: string, params: unknown[] = []) {
    const result = await t.attempt('authenticated', user, sql, params);
    return result.ok ? 'ok' : result.error;
  }

  it('Operario and Jefatura cannot list users or change roles', async () => {
    for (const user of [users.operator, users.manager, users.driver, users.inactiveManager]) {
      expect(await call(user, `select * from public.list_users()`)).toMatch(/not_authorized/);
      expect(await call(user, `select public.assign_role($1, 'fleet_admin')`, [user])).toMatch(
        /not_authorized/,
      );
      expect(await call(user, `select public.set_user_active($1, true)`, [user])).toMatch(
        /not_authorized/,
      );
      expect(await call(user, `select * from public.role_changes`)).toBe('ok');
      expect(await t.as('authenticated', user, `select * from public.role_changes`)).toEqual([]);
    }
    expect(
      await call(users.operator, `update public.profiles set role = 'fleet_admin' where id = $1`, [
        users.operator,
      ]),
    ).toMatch(/permission denied/);
  });

  it('list_users shows email, name, role and state', async () => {
    const list = await t.as<{ id: string; email: string; role: string; is_active: boolean }>(
      'authenticated',
      users.admin,
      `select * from public.list_users()`,
    );
    expect(list).toHaveLength(7);
    expect(list.find((u) => u.id === users.operator)).toMatchObject({
      email: expect.stringContaining('@test.local'),
      role: 'operator',
      is_active: true,
    });
  });

  it('assign_role accepts only the three internal roles and audits the change', async () => {
    const admin = (sql: string, params: unknown[] = []) => call(users.admin, sql, params);
    expect(await admin(`select public.assign_role($1, 'driver')`, [users.operator])).toMatch(
      /invalid_role/,
    );
    expect(await admin(`select public.assign_role($1, 'observer')`, [users.operator])).toMatch(
      /invalid_role/,
    );
    expect(await admin(`select public.assign_role($1, 'boss')`, [users.operator])).toMatch(
      /invalid_role/,
    );
    expect(await admin(`select public.assign_role($1, 'manager')`, [crypto.randomUUID()])).toMatch(
      /user_not_found/,
    );

    await t.as('authenticated', users.admin, `select public.assign_role($1, 'manager')`, [
      users.observer,
    ]);
    await t.as('authenticated', users.admin, `select public.set_user_active($1, false)`, [
      users.observer,
    ]);
    const audit = await t.as<Record<string, unknown>>(
      'authenticated',
      users.admin,
      `select changed_by, action, role_before, role_after, active_before, active_after
       from public.role_changes where target_user = $1 order by changed_at, action`,
      [users.observer],
    );
    expect(audit).toEqual([
      {
        changed_by: users.admin,
        action: 'assign_role',
        role_before: 'observer',
        role_after: 'manager',
        active_before: true,
        active_after: true,
      },
      {
        changed_by: users.admin,
        action: 'set_active',
        role_before: 'manager',
        role_after: 'manager',
        active_before: true,
        active_after: false,
      },
    ]);
    // Put the account back as it was.
    await t.admin(`update public.profiles set role = 'observer', is_active = true where id = $1`, [
      users.observer,
    ]);
  });

  it('never leaves the system without an active Admin', async () => {
    const admin = (sql: string, params: unknown[] = []) => call(users.admin, sql, params);
    // users.admin is the only active Admin.
    expect(await admin(`select public.assign_role($1, 'manager')`, [users.admin])).toMatch(
      /last_active_admin/,
    );
    expect(await admin(`select public.set_user_active($1, false)`, [users.admin])).toMatch(
      /last_active_admin/,
    );

    // With a second active Admin, the first one may step down (rolled back by attempt).
    await t.as('authenticated', users.admin, `select public.assign_role($1, 'fleet_admin')`, [
      users.manager,
    ]);
    expect(await admin(`select public.assign_role($1, 'operator')`, [users.admin])).toBe('ok');
    expect(await admin(`select public.set_user_active($1, false)`, [users.admin])).toBe('ok');
    // ...but not both: the last remaining one is protected again.
    const both = await t.attempt(
      'authenticated',
      users.admin,
      `select public.set_user_active($1, false), public.set_user_active($2, false)`,
      [users.manager, users.admin],
    );
    expect(both.ok ? 'ok' : both.error).toMatch(/last_active_admin/);
    await t.admin(`update public.profiles set role = 'manager' where id = $1`, [users.manager]);
  });
});
