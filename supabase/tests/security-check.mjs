// Security check against the DEVELOPMENT Supabase project (TSGDEV). No Docker.
//
// Signs in as three test users plus the anon role and verifies that only the active
// fleet_admin can read or write tables, views, RPC functions and the vehicle-files
// bucket, and that anon, driver and an inactive admin are denied everywhere.
//
// Run from the repo root:  pnpm security:check
// Credentials come from supabase/tests/.env.security (git-ignored), see
// supabase/tests/security-check.env.example and docs/supabase-setup.md.
//
// Safety rules (docs/decisions.md, 81–84):
//   * Pre-check before ANY write: the three emails and user ids must be different and
//     each account must have the expected role / is_active (read with its own session)
//     and the expected is_fleet_admin(). Otherwise it aborts (exit 2) without changes.
//   * Negative and destructive cases only target temporary objects created by the
//     admin for this run (fleet, decoy vehicle, demo canary, decoy file) or a test
//     user's own profile. Never seed data, never filters that match a whole table.
//   * After each actor the admin checks that every target is intact. Anything changed
//     is a SEVERE failure, printed with the instructions to repair it.
//   * Storage is checked with list() / info() (database), never download(): the CDN
//     can answer a download from cache after the object was deleted.
//   * Cleanup always runs (finally) and reports what it could not remove.
import { createClient } from '@supabase/supabase-js';

const env = (name) => {
  const value = process.env[name];
  if (!value) {
    console.error(`Falta la variable ${name}. Revisa supabase/tests/.env.security.`);
    process.exit(2);
  }
  return value;
};

const URL = env('SUPABASE_URL');
const ANON_KEY = env('SUPABASE_ANON_KEY');
const USERS = {
  admin: { email: env('TEST_ADMIN_EMAIL'), password: env('TEST_ADMIN_PASSWORD') },
  driver: { email: env('TEST_DRIVER_EMAIL'), password: env('TEST_DRIVER_PASSWORD') },
  inactive: { email: env('TEST_INACTIVE_EMAIL'), password: env('TEST_INACTIVE_PASSWORD') },
};
/** What each account must be before the check may write anything. */
const EXPECTED = {
  admin: { role: 'fleet_admin', is_active: true, isFleetAdmin: true },
  driver: { role: 'driver', is_active: true, isFleetAdmin: false },
  inactive: { role: 'fleet_admin', is_active: false, isFleetAdmin: false },
};

const BUCKET = 'vehicle-files';
const TABLES = [
  'profiles',
  'fleets',
  'vehicles',
  'vehicle_photos',
  'parts',
  'part_attachments',
  'maintenances',
  'storage_deletions',
];
const VIEWS = ['fleets_with_stats', 'vehicle_next_maintenance', 'fleet_maintenance_alerts'];
const ZERO_UUID = '00000000-0000-0000-0000-000000000000';
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const RUN = Math.random().toString(36).slice(2, 7).toUpperCase();
const FLEET_NAME = `Seguridad ${RUN}`;

const results = [];
const severe = [];
const record = (actor, check, ok, detail = '') => {
  results.push({ actor, check, ok, detail });
};
const recordSevere = (actor, check, detail, repair = '') => {
  record(actor, `GRAVE: ${check}`, false, detail);
  severe.push({ actor, check, repair });
};

class Abort extends Error {}

function newClient() {
  return createClient(URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function signedIn(name) {
  const client = newClient();
  const { data, error } = await client.auth.signInWithPassword(USERS[name]);
  if (error) throw new Abort(`No se pudo iniciar sesión como ${name}: ${error.message}`);
  return { client, id: data.user.id };
}

/** Denied = an error, or nothing read / changed. */
const denied = ({ data, error }) =>
  Boolean(error) || data === null || (Array.isArray(data) && data.length === 0);
const describeResult = ({ data, error }) =>
  error
    ? `${error.code ?? ''} ${error.message}`.trim()
    : `${Array.isArray(data) ? data.length : 1} fila(s)`;
const sqlString = (value) => `'${String(value).replaceAll("'", "''")}'`;

// -----------------------------------------------------------------------------
// Pre-check: nothing is written until every account is exactly what it should be.
// -----------------------------------------------------------------------------
function checkDistinctEmails() {
  const seen = new Map();
  for (const [name, { email }] of Object.entries(USERS)) {
    const key = email.trim().toLowerCase();
    if (seen.has(key)) {
      throw new Abort(
        `TEST_${seen.get(key).toUpperCase()}_EMAIL y TEST_${name.toUpperCase()}_EMAIL son el mismo correo. ` +
          'Cada variable debe apuntar a una cuenta distinta.',
      );
    }
    seen.set(key, name);
  }
}

async function preCheck(sessions, anon) {
  const ids = Object.values(sessions).map((s) => s.id);
  if (new Set(ids).size !== ids.length) {
    throw new Abort('Dos variables de prueba inician sesión con el mismo usuario.');
  }

  const problems = [];
  for (const [name, { client, id }] of Object.entries(sessions)) {
    const expected = EXPECTED[name];
    // Every user may read their own profile (profiles_select_own), even when inactive.
    const profile = await client.from('profiles').select('role, is_active').eq('id', id).single();
    const isAdmin = await client.rpc('is_fleet_admin');
    const role = profile.data?.role;
    const active = profile.data?.is_active;
    const ok =
      !profile.error &&
      !isAdmin.error &&
      role === expected.role &&
      active === expected.is_active &&
      isAdmin.data === expected.isFleetAdmin;
    record(
      'previa',
      `cuenta ${name}: ${expected.role}, ${expected.is_active ? 'activa' : 'inactiva'}`,
      ok,
      profile.error
        ? describeResult(profile)
        : `role=${role}, is_active=${active}, is_fleet_admin=${isAdmin.error ? isAdmin.error.message : isAdmin.data}`,
    );
    if (!ok) problems.push(name);
  }

  // anon must not even reach is_fleet_admin() (no EXECUTE grant).
  const anonAdmin = await anon.rpc('is_fleet_admin');
  const anonOk = Boolean(anonAdmin.error) || anonAdmin.data === false;
  record('previa', 'anon: is_fleet_admin() denegada', anonOk, describeResult(anonAdmin));
  if (!anonOk) problems.push('anon');

  if (problems.length > 0) {
    throw new Abort(
      `La comprobación previa falló para: ${problems.join(', ')}. No se hizo ningún cambio. ` +
        'Corrige los perfiles de prueba (docs/supabase-setup.md, paso 7) y vuelve a correr la prueba.',
    );
  }
}

// -----------------------------------------------------------------------------
// Admin: full access, and the temporary objects every other check works on.
// -----------------------------------------------------------------------------
const temp = { fleetId: null, mainVehicleId: null, vehicleIds: [], photoPath: null };

async function createVehicle(client, label, extra = {}) {
  const code = `S${RUN}${label}`;
  const res = await client
    .from('vehicles')
    .insert({
      fleet_id: temp.fleetId,
      internal_code: code,
      plate: code,
      brand: 'Prueba',
      model: 'Seguridad',
      year: 2024,
      type: 'truck',
      fuel_type: 'diesel',
      ...extra,
    })
    .select()
    .single();
  if (!res.error) temp.vehicleIds.push(res.data.id);
  return res;
}

/** Existence through list() (database), not download() (the CDN may answer from cache). */
async function fileExists(client, path) {
  const folder = path.slice(0, path.lastIndexOf('/'));
  const name = path.slice(path.lastIndexOf('/') + 1);
  const res = await client.storage.from(BUCKET).list(folder, { search: name });
  if (res.error) return { error: res.error };
  return { exists: res.data.some((o) => o.name === name) };
}

async function adminSetup(client) {
  const actor = 'admin';
  for (const name of [...TABLES, ...VIEWS]) {
    const res = await client.from(name).select('*').limit(1);
    record(actor, `leer ${name}`, !res.error, describeResult(res));
  }

  const fleet = await client
    .from('fleets')
    .insert({ name: FLEET_NAME, owner_name: 'Prueba de seguridad' })
    .select()
    .single();
  record(actor, 'crear flota', !fleet.error, describeResult(fleet));
  if (fleet.error) throw new Error('El administrador no pudo crear la flota de prueba.');
  temp.fleetId = fleet.data.id;

  const vehicle = await createVehicle(client, 'V');
  record(actor, 'crear vehículo', !vehicle.error, describeResult(vehicle));
  if (vehicle.error) throw new Error('El administrador no pudo crear el vehículo de prueba.');
  const vehicleId = vehicle.data.id;
  temp.mainVehicleId = vehicleId;

  const updated = await client
    .from('fleets')
    .update({ owner_name: 'Prueba de seguridad (editada)' })
    .eq('id', temp.fleetId)
    .select();
  record(
    actor,
    'editar flota',
    !updated.error && updated.data.length === 1,
    describeResult(updated),
  );

  const part = await client
    .from('parts')
    .insert({ vehicle_id: vehicleId, name: 'Filtro', purchased_from: 'Tienda', quantity: 1.5 })
    .select()
    .single();
  record(actor, 'crear repuesto', !part.error, describeResult(part));

  const maintenance = await client
    .from('maintenances')
    .insert({
      vehicle_id: vehicleId,
      title: 'Servicio de prueba',
      scheduled_on: new Date().toISOString().slice(0, 10),
      recurrence_unit: 'months',
      recurrence_every: 3,
    })
    .select()
    .single();
  record(actor, 'crear mantenimiento', !maintenance.error, describeResult(maintenance));

  const photoPath = `${vehicleId}/photos/${crypto.randomUUID()}-seguridad.png`;
  temp.photoPath = photoPath;
  const upload = await client.storage
    .from(BUCKET)
    .upload(photoPath, PNG_1X1, { contentType: 'image/png' });
  record(actor, 'subir archivo', !upload.error, upload.error?.message ?? photoPath);

  const badUpload = await client.storage
    .from(BUCKET)
    .upload(`${vehicleId}/otra-carpeta/x.png`, PNG_1X1, { contentType: 'image/png' });
  record(
    actor,
    'rechaza ruta inválida',
    Boolean(badUpload.error),
    badUpload.error?.message ?? 'se subió',
  );

  const info = await client.storage.from(BUCKET).info(photoPath);
  record(actor, 'ver datos del archivo (info)', !info.error, info.error?.message ?? 'ok');

  const photo = await client
    .from('vehicle_photos')
    .insert({
      vehicle_id: vehicleId,
      storage_path: photoPath,
      file_name: 'seguridad.png',
      mime_type: 'image/png',
      size_bytes: PNG_1X1.length,
    })
    .select()
    .single();
  record(
    actor,
    'registrar foto (primera = principal)',
    !photo.error && photo.data.is_primary === true,
    describeResult(photo),
  );

  const primary = await client.rpc('set_primary_vehicle_photo', { p_photo_id: photo.data?.id });
  record(actor, 'rpc set_primary_vehicle_photo', !primary.error, primary.error?.message ?? 'ok');

  const complete = await client.rpc('complete_maintenance', {
    p_maintenance_id: maintenance.data?.id,
    p_completed_on: new Date().toISOString().slice(0, 10),
    p_mileage_km: 1000,
    p_next_scheduled_on: new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10),
  });
  record(
    actor,
    'rpc complete_maintenance',
    !complete.error && complete.data?.next_id && complete.data?.odometer?.new_km === 1000,
    complete.error?.message ?? JSON.stringify(complete.data),
  );

  // Informative only: how many sample vehicles there are right now.
  const demoCount = await client.rpc('demo_vehicle_count');
  record(
    actor,
    'rpc demo_vehicle_count (informativo)',
    !demoCount.error,
    demoCount.error?.message ?? `${demoCount.data} vehículo(s) de ejemplo`,
  );
}

/** Fresh targets for one actor's negative cases, so one failure cannot hide another. */
async function createTargets(admin, actor) {
  const label = { anon: 'A', driver: 'D', inactivo: 'I' }[actor];
  const decoy = await createVehicle(admin, `${label}S`);
  // Canary: a temporary SAMPLE vehicle. If delete_demo_vehicles() ran without permission,
  // it disappears together with every other sample vehicle.
  const canary = await createVehicle(admin, `${label}C`, { is_demo: true });
  const decoyFile = `${temp.mainVehicleId}/photos/${crypto.randomUUID()}-senuelo-${label}.png`;
  const upload = await admin.storage
    .from(BUCKET)
    .upload(decoyFile, PNG_1X1, { contentType: 'image/png' });
  if (decoy.error || canary.error || upload.error) {
    throw new Error(
      `El administrador no pudo crear los objetos temporales para ${actor}: ` +
        [decoy.error?.message, canary.error?.message, upload.error?.message]
          .filter(Boolean)
          .join('; '),
    );
  }
  return { decoyVehicleId: decoy.data.id, canaryVehicleId: canary.data.id, decoyFile };
}

// -----------------------------------------------------------------------------
// Everyone else: denied everywhere, only against temporary targets.
// -----------------------------------------------------------------------------
async function checkDenied(actor, client, ownUserId, targets, profileTargetId) {
  for (const name of [...TABLES, ...VIEWS]) {
    const res = await client.from(name).select('*');
    if (name === 'profiles' && ownUserId) {
      // A user may read exactly their own profile, nothing else.
      const ok = !res.error && res.data.length === 1 && res.data[0].id === ownUserId;
      record(actor, 'leer profiles (solo el propio)', ok, describeResult(res));
      continue;
    }
    record(actor, `leer ${name}`, denied(res), describeResult(res));
  }

  const insert = await client
    .from('fleets')
    .insert({ name: `${FLEET_NAME} NO`, owner_name: 'Prueba de seguridad' })
    .select();
  record(actor, 'crear flota', denied(insert), describeResult(insert));
  if (!insert.error && insert.data?.[0]?.id) targets.createdFleetId = insert.data[0].id;

  const update = await client
    .from('fleets')
    .update({ name: `${FLEET_NAME} NO` })
    .eq('id', temp.fleetId)
    .select();
  record(actor, 'editar flota temporal', denied(update), describeResult(update));

  const del = await client.from('vehicles').delete().eq('id', targets.decoyVehicleId).select();
  record(actor, 'borrar vehículo señuelo', denied(del), describeResult(del));

  const profile = await client
    .from('profiles')
    .update({ role: 'fleet_admin', is_active: true })
    .eq('id', profileTargetId)
    .select();
  record(actor, 'subirse de rol (solo su perfil)', denied(profile), describeResult(profile));

  const rpcs = [
    ['complete_maintenance', { p_maintenance_id: ZERO_UUID, p_completed_on: '2026-01-01' }],
    ['set_primary_vehicle_photo', { p_photo_id: ZERO_UUID }],
    ['remove_vehicle_photo', { p_photo_id: ZERO_UUID }],
    // Called for real: the pre-check confirmed this actor is not an admin, and the
    // admin's canary (is_demo = true) shows afterwards whether anything was deleted.
    ['delete_demo_vehicles', {}],
    ['demo_vehicle_count', {}],
    ['is_valid_vehicle_file_path', { object_name: targets.decoyFile }],
  ];
  for (const [fn, args] of rpcs) {
    const res = await client.rpc(fn, args);
    // is_valid_vehicle_file_path may run for authenticated users, but must not see the vehicle.
    const ok =
      fn === 'is_valid_vehicle_file_path' && actor !== 'anon'
        ? res.data !== true
        : Boolean(res.error);
    record(
      actor,
      `rpc ${fn}`,
      ok,
      res.error ? `${res.error.code ?? ''} ${res.error.message}` : JSON.stringify(res.data),
    );
  }

  const upload = await client.storage
    .from(BUCKET)
    .upload(`${temp.mainVehicleId}/photos/${crypto.randomUUID()}-intruso.png`, PNG_1X1, {
      contentType: 'image/png',
    });
  record(actor, 'subir archivo', Boolean(upload.error), upload.error?.message ?? 'se subió');
  const list = await client.storage.from(BUCKET).list(`${temp.mainVehicleId}/photos`);
  record(actor, 'listar bucket', denied(list), describeResult(list));
  const info = await client.storage.from(BUCKET).info(targets.decoyFile);
  record(
    actor,
    'ver datos del archivo (info)',
    Boolean(info.error),
    info.error?.message ?? 'se vio',
  );
  const remove = await client.storage.from(BUCKET).remove([targets.decoyFile]);
  record(actor, 'borrar archivo señuelo', denied(remove), describeResult(remove));
}

/** The admin checks that nothing the actor targeted changed. */
async function verifyTargets(admin, actor, targets, profileTargetId, profileBefore) {
  const fleet = await admin.from('fleets').select('name').eq('id', temp.fleetId).single();
  if (fleet.error || fleet.data.name !== FLEET_NAME) {
    await admin.from('fleets').update({ name: FLEET_NAME }).eq('id', temp.fleetId);
    recordSevere(
      actor,
      'cambió la flota temporal',
      fleet.error ? describeResult(fleet) : fleet.data.name,
      'Se restauró su nombre.',
    );
  } else {
    record(actor, 'la flota temporal sigue igual', true);
  }

  const vehicles = await admin
    .from('vehicles')
    .select('id')
    .in('id', [targets.decoyVehicleId, targets.canaryVehicleId]);
  const present = new Set((vehicles.data ?? []).map((v) => v.id));
  if (!present.has(targets.decoyVehicleId)) {
    recordSevere(actor, 'se borró el vehículo señuelo', describeResult(vehicles));
  } else {
    record(actor, 'el vehículo señuelo sigue', true);
  }
  if (!present.has(targets.canaryVehicleId)) {
    recordSevere(
      actor,
      'se borró el canario: delete_demo_vehicles() funcionó sin permiso',
      describeResult(vehicles),
      'Se borraron TODOS los vehículos de ejemplo. Recárgalos siguiendo ' +
        'docs/supabase-setup.md, sección "Reponer los vehículos de ejemplo".',
    );
  } else {
    record(actor, 'el canario de ejemplo sigue', true);
  }

  const file = await fileExists(admin, targets.decoyFile);
  if (file.error || !file.exists) {
    recordSevere(actor, 'se borró el archivo señuelo', file.error?.message ?? 'no está');
  } else {
    record(actor, 'el archivo señuelo sigue', true);
  }

  if (targets.createdFleetId) {
    await admin.from('fleets').delete().eq('id', targets.createdFleetId);
    recordSevere(actor, 'pudo crear una flota', targets.createdFleetId, 'Se borró esa flota.');
  }

  await verifyProfile(admin, actor, profileTargetId, profileBefore);
}

async function readProfile(admin, id) {
  const res = await admin.from('profiles').select('role, is_active').eq('id', id).single();
  if (res.error) {
    throw new Error(`El administrador no pudo leer el perfil ${id}: ${res.error.message}`);
  }
  return res.data;
}

async function verifyProfile(admin, actor, id, before) {
  const after = await readProfile(admin, id);
  if (after.role === before.role && after.is_active === before.is_active) {
    record(actor, 'el perfil sigue igual', true, `${after.role}, is_active=${after.is_active}`);
    return;
  }
  const restoreSql =
    `update public.profiles set role = ${sqlString(before.role)}, is_active = ${before.is_active} ` +
    `where id = ${sqlString(id)};`;
  // Try the API first (policy profiles_admin_update); the SQL is printed in any case.
  const restored = await admin
    .from('profiles')
    .update({ role: before.role, is_active: before.is_active })
    .eq('id', id)
    .select();
  const apiOk = !restored.error && restored.data.length === 1;
  recordSevere(
    actor,
    'cambió el perfil (subirse de rol funcionó)',
    `antes ${before.role}/${before.is_active}, después ${after.role}/${after.is_active}`,
    `${apiOk ? 'Se restauró por la API; compruébalo.' : 'No se pudo restaurar por la API.'} ` +
      `Para restaurarlo a mano, ejecuta en el SQL Editor:\n    ${restoreSql}`,
  );
}

// -----------------------------------------------------------------------------
// Cleanup: always runs; reports anything it could not remove.
// -----------------------------------------------------------------------------
async function adminCleanup(client) {
  const actor = 'limpieza';
  const leftovers = [];

  if (temp.vehicleIds.length > 0) {
    // Every object under the temporary vehicles, including uploads that should have failed.
    const paths = new Set(temp.photoPath ? [temp.photoPath] : []);
    for (const id of temp.vehicleIds) {
      for (const folder of [`${id}/photos`, `${id}/otra-carpeta`]) {
        const res = await client.storage.from(BUCKET).list(folder, { limit: 100 });
        for (const o of res.data ?? []) if (o.id) paths.add(`${folder}/${o.name}`);
      }
    }

    const removed = await client.from('vehicles').delete().in('id', temp.vehicleIds).select('id');
    const mainRemoved = (removed.data ?? []).some((v) => v.id === temp.mainVehicleId);
    record(
      actor,
      'borrar vehículo principal (cascada)',
      !removed.error && mainRemoved,
      describeResult(removed),
    );

    const queue = await client.from('storage_deletions').select('id, storage_path');
    const queued = (queue.data ?? []).filter((q) =>
      temp.vehicleIds.some((id) => q.storage_path.startsWith(`${id}/`)),
    );
    if (temp.photoPath) {
      record(
        actor,
        'la cola storage_deletions recibe la foto',
        queued.some((q) => q.storage_path === temp.photoPath),
        `${queued.length} ruta(s)`,
      );
    }
    for (const q of queued) paths.add(q.storage_path);

    if (paths.size > 0) {
      const storageRemove = await client.storage.from(BUCKET).remove([...paths]);
      record(
        actor,
        'borrar archivos de Storage',
        !storageRemove.error,
        storageRemove.error?.message ?? `${storageRemove.data.length} archivo(s)`,
      );
    }
    if (queued.length > 0) {
      await client
        .from('storage_deletions')
        .delete()
        .in(
          'id',
          queued.map((q) => q.id),
        );
    }

    let pending = 0;
    for (const path of paths) {
      const file = await fileExists(client, path);
      if (file.error || file.exists) {
        pending += 1;
        leftovers.push(`Storage ${BUCKET}: ${path}`);
      }
    }
    record(
      actor,
      'el archivo ya no existe (list)',
      pending === 0,
      pending === 0 ? `${paths.size} revisado(s)` : `${pending} sigue(n) en Storage`,
    );
    const stillThere = await client.from('vehicles').select('id').in('id', temp.vehicleIds);
    for (const v of stillThere.data ?? []) leftovers.push(`vehicles: ${v.id}`);
  }

  if (temp.fleetId) {
    const fleet = await client.from('fleets').delete().eq('id', temp.fleetId).select();
    const ok = !fleet.error && fleet.data.length === 1;
    record(actor, 'borrar flota temporal', ok, describeResult(fleet));
    if (!ok) leftovers.push(`fleets: ${temp.fleetId} (${FLEET_NAME})`);
  }
  return leftovers;
}

// -----------------------------------------------------------------------------
function printSummary(leftovers) {
  const failed = results.filter((r) => !r.ok);
  for (const actor of ['previa', 'admin', 'anon', 'driver', 'inactivo', 'limpieza']) {
    const rows = results.filter((x) => x.actor === actor);
    if (rows.length === 0) continue;
    console.log(`\n== ${actor}`);
    for (const r of rows) {
      console.log(`  ${r.ok ? 'OK   ' : 'FALLA'} ${r.check.padEnd(44)} ${r.detail}`);
    }
  }
  if (leftovers.length > 0) {
    console.log('\nObjetos temporales que quedaron (bórralos desde el panel):');
    for (const l of leftovers) console.log(`  - ${l}`);
  }
  if (severe.length > 0) {
    console.log('\n!! FALLAS GRAVES: una regla de seguridad no se cumplió.');
    for (const s of severe) {
      console.log(`  - [${s.actor}] ${s.check}${s.repair ? `\n    ${s.repair}` : ''}`);
    }
  }
  console.log(`\n${results.length - failed.length} de ${results.length} comprobaciones correctas.`);
  return failed.length;
}

async function main() {
  console.log(`Proyecto: ${URL}\n`);
  checkDistinctEmails();
  const sessions = {
    admin: await signedIn('admin'),
    driver: await signedIn('driver'),
    inactive: await signedIn('inactive'),
  };
  const anon = newClient();
  await preCheck(sessions, anon);

  const admin = sessions.admin.client;
  let leftovers = [];
  try {
    await adminSetup(admin);
    const actors = [
      // anon has no profile: its "raise role" case targets the inactive TEST user's profile.
      ['anon', anon, null, sessions.inactive.id],
      ['driver', sessions.driver.client, sessions.driver.id, sessions.driver.id],
      ['inactivo', sessions.inactive.client, sessions.inactive.id, sessions.inactive.id],
    ];
    for (const [actor, client, ownId, profileTargetId] of actors) {
      const targets = await createTargets(admin, actor);
      const profileBefore = await readProfile(admin, profileTargetId);
      await checkDenied(actor, client, ownId, targets, profileTargetId);
      await verifyTargets(admin, actor, targets, profileTargetId, profileBefore);
    }
  } catch (error) {
    record(
      'admin',
      'la prueba se interrumpió',
      false,
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    leftovers = await adminCleanup(admin);
  }

  const failedCount = printSummary(leftovers);
  if (failedCount > 0) {
    console.error(`${failedCount} comprobación(es) fallaron.`);
    process.exit(1);
  }
}

main().catch((error) => {
  if (error instanceof Abort) {
    printSummary([]);
    console.error(`\nABORTADO: ${error.message}`);
    process.exit(2);
  }
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
