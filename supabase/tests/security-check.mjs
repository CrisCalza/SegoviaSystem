// Security check against the DEVELOPMENT Supabase project (TSGDEV). No Docker.
//
// Signs in as five test users (Admin, Jefatura, Operario, driver and an inactive admin)
// plus the anon role and checks the permission matrix of the roles migration: what each
// role may read and write in tables, views, RPC functions and the vehicle-files bucket,
// the Operario limits (no deleting, no editing vehicles, no way around files.delete), and
// user management (only the Admin; the others are denied).
//
// Run from the repo root:  pnpm security:check
// Offline mode:            pnpm security:check --self-check
//   Loads the configuration and expected-capabilities.json, validates both and exits 0
//   without any network call or write (the Vitest test runs it with dummy values).
// Credentials come from supabase/tests/.env.security (git-ignored), see
// supabase/tests/security-check.env.example and docs/supabase-setup.md.
//
// Safety rules (docs/decisions.md, 81–84 and the phase 3 decisions):
//   * Pre-check before ANY write: the five emails and user ids must be different and each
//     account must have the expected role, is_active and my_capabilities() (read with its
//     own session). Otherwise it aborts (exit 2) without changes.
//   * Every case targets temporary objects the Admin created for this run (fleets,
//     vehicles, parts, attachments, maintenances, files, a demo canary) or a test user's
//     own profile. Never sample data, never filters that match a whole table.
//   * After each actor the Admin checks that the targets that had to survive are intact.
//     Anything changed by a call that should have been denied is a SEVERE failure,
//     printed with the instructions to repair it.
//   * The assign_role round trip on the inactive test account restores its role and state
//     in a finally block, checks it again and prints the exact SQL if it could not.
//   * Storage is checked with list() / info() (database), never download(): the CDN can
//     answer a download from cache after the object was deleted.
//   * Cleanup always runs (finally) and reports what it could not remove.
//   * Phase A (employees, catalogs, driver assignments): temporary employees, models and
//     catalog rows named "Seguridad <RUN> ...", removed in the cleanup; the vehicle_drivers
//     rows go away with the temporary vehicles (cascade).
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import {
  CLEANUP_ORDER,
  cleanupSqlBlock,
  findLeftovers,
  HISTORY_TABLES,
  inCleanupOrder,
  NAME_COLUMNS,
} from './cleanup-plan.mjs';
import { incompleteReport, runSections } from './section-runner.mjs';
import {
  cleanupPhaseCatalog,
  cleanupPhaseDocuments,
  phaseSections,
  PHASE_PROBE,
  PHASE_STATE_TABLES,
  PHASE_TABLES,
  PHASE_VIEWS,
} from './security-check-phases.mjs';
import { svAddDays, svToday } from './sv-date.mjs';

const env = (name) => {
  const value = process.env[name];
  if (!value) {
    console.error(`Falta la variable ${name}. Revisa supabase/tests/.env.security.`);
    process.exit(2);
  }
  return value;
};

const SUPABASE_URL = env('SUPABASE_URL');
const ANON_KEY = env('SUPABASE_ANON_KEY');
const USERS = {
  admin: { email: env('TEST_ADMIN_EMAIL'), password: env('TEST_ADMIN_PASSWORD') },
  manager: { email: env('TEST_MANAGER_EMAIL'), password: env('TEST_MANAGER_PASSWORD') },
  operator: { email: env('TEST_OPERATOR_EMAIL'), password: env('TEST_OPERATOR_PASSWORD') },
  driver: { email: env('TEST_DRIVER_EMAIL'), password: env('TEST_DRIVER_PASSWORD') },
  inactive: { email: env('TEST_INACTIVE_EMAIL'), password: env('TEST_INACTIVE_PASSWORD') },
};

/**
 * The permission matrix expected in the database, by role. Single source shared with the PGlite
 * test (which compares it with the migrations and with domain/permissions.ts): every phase that
 * adds capabilities updates this file together with its migrations.
 */
const MATRIX = JSON.parse(
  readFileSync(new URL('./expected-capabilities.json', import.meta.url), 'utf8'),
);
const ROLES = ['fleet_admin', 'manager', 'operator', 'operations', 'driver', 'observer'];

/** Problems in the shape of expected-capabilities.json (empty when it is valid). */
function matrixProblems(matrix) {
  if (typeof matrix !== 'object' || matrix === null || Array.isArray(matrix)) {
    return ['debe ser un objeto { rol: [capacidades] }'];
  }
  const problems = [];
  for (const role of ROLES) {
    if (!(role in matrix)) problems.push(`falta el rol ${role}`);
  }
  for (const [role, list] of Object.entries(matrix)) {
    if (!ROLES.includes(role)) problems.push(`rol desconocido: ${role}`);
    if (!Array.isArray(list)) {
      problems.push(`${role}: debe ser una lista`);
      continue;
    }
    for (const capability of list) {
      if (typeof capability !== 'string' || !/^[a-z]+\.[a-z]+$/.test(capability)) {
        problems.push(`${role}: capacidad inválida ${JSON.stringify(capability)}`);
      }
    }
    if (new Set(list).size !== list.length) problems.push(`${role}: capacidades repetidas`);
  }
  return problems;
}
const MATRIX_PROBLEMS = matrixProblems(MATRIX);
if (MATRIX_PROBLEMS.length > 0) {
  console.error(`expected-capabilities.json no es válido:\n  ${MATRIX_PROBLEMS.join('\n  ')}`);
  process.exit(2);
}
const capabilitiesOf = (role) => {
  const list = MATRIX[role];
  if (!Array.isArray(list)) {
    console.error(`expected-capabilities.json no tiene el rol ${role}.`);
    process.exit(2);
  }
  return [...list].sort();
};
const ADMIN_CAPABILITIES = capabilitiesOf('fleet_admin');
const MANAGER_CAPABILITIES = capabilitiesOf('manager');
const OPERATOR_CAPABILITIES = capabilitiesOf('operator');
/** What each account must be before the check may write anything. */
const EXPECTED = {
  admin: { role: 'fleet_admin', is_active: true, capabilities: ADMIN_CAPABILITIES },
  manager: { role: 'manager', is_active: true, capabilities: MANAGER_CAPABILITIES },
  operator: { role: 'operator', is_active: true, capabilities: OPERATOR_CAPABILITIES },
  driver: { role: 'driver', is_active: true, capabilities: capabilitiesOf('driver') },
  // Inactive: no capabilities whatever the role.
  inactive: { role: 'fleet_admin', is_active: false, capabilities: [] },
};

/** Names missing from and extra in `got`, compared with `want`. */
function capabilityDiff(got, want) {
  const have = new Set(got);
  const expected = new Set(want);
  return {
    missing: want.filter((c) => !have.has(c)),
    extra: got.filter((c) => !expected.has(c)),
  };
}

const BUCKET = 'vehicle-files';
const TABLES = [
  'profiles',
  'fleets',
  'vehicles',
  'vehicle_photos',
  'maintenances',
  'storage_deletions',
  'role_capabilities',
  'role_changes',
  'employee_roles',
  'employees',
  'vehicle_models',
  'part_categories',
  'units_of_measure',
  'maintenance_types',
  'vehicle_drivers',
];
const VIEWS = [
  'fleets_with_stats',
  'vehicle_next_maintenance',
  'fleet_maintenance_alerts',
  'vehicle_current_driver',
];
/**
 * What the database has, decided once after the pre-check (detectSchema). The per-vehicle parts
 * are `parts` before phase B, `parts_legacy` after it and gone after 20261128900000; the tables
 * of each phase exist only once its migration is applied, and each group of migrations is
 * checked right after its push.
 */
const SCHEMA = { legacyParts: null, legacyAttachments: null, phases: new Set() };
const tablesNow = () => [
  ...TABLES,
  ...(SCHEMA.legacyParts ? [SCHEMA.legacyParts, SCHEMA.legacyAttachments] : []),
  ...[...SCHEMA.phases].flatMap((phase) => PHASE_TABLES[phase] ?? []),
];
const viewsNow = () => [
  ...VIEWS,
  ...[...SCHEMA.phases].flatMap((phase) => PHASE_VIEWS[phase] ?? []),
];

const missingTable = (error) =>
  Boolean(error) &&
  /42P01|42703|PGRST204|PGRST205|does not exist|schema cache/.test(
    `${error.code ?? ''} ${error.message ?? ''}`,
  );

/**
 * Whether a table (or a column of it) answers. A GET, never a HEAD request: for a missing table
 * PostgREST answers 404 with PGRST205 in the body, but a HEAD response has no body and
 * supabase-js turns an empty 404 into a success, so a HEAD probe "finds" tables that are gone
 * (that is how parts_legacy was reported after 20261128900000 dropped it).
 */
async function tableExists(client, table, columns = '*') {
  const res = await client.from(table).select(columns).limit(1);
  if (!res.error) return true;
  if (missingTable(res.error) || res.status === 404) return false;
  throw new Error(`no se pudo comprobar ${table}: ${res.error.code ?? ''} ${res.error.message}`);
}

async function detectSchema(client) {
  if (await tableExists(client, 'parts_legacy', 'id')) {
    SCHEMA.legacyParts = 'parts_legacy';
    SCHEMA.legacyAttachments = 'part_attachments_legacy';
  } else if (await tableExists(client, 'parts', 'vehicle_id')) {
    SCHEMA.legacyParts = 'parts';
    SCHEMA.legacyAttachments = 'part_attachments';
  }
  for (const [phase, table] of Object.entries(PHASE_PROBE)) {
    if (await tableExists(client, table)) SCHEMA.phases.add(phase);
  }
  const phases = [...SCHEMA.phases].join(', ') || 'ninguna';
  record(
    'previa',
    'esquema detectado',
    true,
    `repuestos por vehículo: ${SCHEMA.legacyParts ?? 'borrados'}; fases nuevas: ${phases}`,
  );
  if (!SCHEMA.legacyParts) {
    recordNa(
      'previa',
      'repuestos por vehículo (parts_legacy, part_attachments_legacy)',
      'las tablas no existen (20261128900000_drop_legacy_parts aplicada): sus comprobaciones se omiten',
    );
  }
  for (const phase of Object.keys(PHASE_PROBE)) {
    if (!SCHEMA.phases.has(phase)) {
      recordNa(
        'previa',
        `fase ${phase}`,
        `${PHASE_PROBE[phase]} no existe: la fase no está aplicada`,
      );
    }
  }
}

const ZERO_UUID = '00000000-0000-0000-0000-000000000000';
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const RUN = Math.random().toString(36).slice(2, 7).toUpperCase();
const FLEET_NAME = `Seguridad ${RUN}`;

const results = [];
/** Not applicable: the table or phase it checks does not exist in this database. */
const NA = 'n/a';
function recordNa(actor, check, detail) {
  results.push({ actor, check, ok: true, na: true, detail: `${NA}: ${detail}` });
}
const severe = [];
const record = (actor, check, ok, detail = '') => {
  results.push({ actor, check, ok, detail });
};
const recordSevere = (actor, check, detail, repair = '') => {
  record(actor, `GRAVE: ${check}`, false, detail);
  severe.push({ actor, check, repair });
};

class Abort extends Error {}

/** First line of every run (the normal one and --self-check). */
const projectBanner = () => `Proyecto: ${SUPABASE_URL}`;

function newClient() {
  return createClient(SUPABASE_URL, ANON_KEY, {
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
    const caps = await client.rpc('my_capabilities');
    const role = profile.data?.role;
    const active = profile.data?.is_active;
    const got = Array.isArray(caps.data) ? [...caps.data].sort() : null;
    const want = [...expected.capabilities].sort();
    // Compared by name, never by count: the detail says exactly which ones differ.
    const diff = got ? capabilityDiff(got, want) : null;
    const capsOk = diff !== null && diff.missing.length === 0 && diff.extra.length === 0;
    const ok =
      !profile.error &&
      !caps.error &&
      role === expected.role &&
      active === expected.is_active &&
      capsOk;
    const capsDetail = caps.error
      ? caps.error.message
      : capsOk
        ? `${want.length} como se esperaba`
        : [
            diff?.missing.length ? `faltan: ${diff.missing.join(', ')}` : '',
            diff?.extra.length ? `sobran: ${diff.extra.join(', ')}` : '',
          ]
            .filter(Boolean)
            .join('; ');
    record(
      'previa',
      `cuenta ${name}: ${expected.role}, ${expected.is_active ? 'activa' : 'inactiva'}`,
      ok,
      profile.error
        ? describeResult(profile)
        : `role=${role}, is_active=${active}, capacidades: ${capsDetail}`,
    );
    if (!ok) problems.push(name);
  }

  // anon must not even reach the capability functions (no EXECUTE grant).
  for (const fn of ['my_capabilities', 'is_fleet_admin']) {
    const res = await anon.rpc(fn);
    const anonOk =
      Boolean(res.error) || (Array.isArray(res.data) ? res.data.length === 0 : res.data === false);
    record('previa', `anon: ${fn}() denegada`, anonOk, describeResult(res));
    if (!anonOk) problems.push('anon');
  }

  if (problems.length > 0) {
    throw new Abort(
      `La comprobación previa falló para: ${problems.join(', ')}. No se hizo ningún cambio. ` +
        'Corrige los perfiles de prueba (docs/supabase-setup.md, "Cuentas de prueba") y vuelve a correr la prueba.',
    );
  }
}

// -----------------------------------------------------------------------------
// Temporary objects, all created by the Admin.
// -----------------------------------------------------------------------------
const temp = {
  fleetId: null,
  mainVehicleId: null,
  paths: new Set(),
  photoPath: null,
  // Phase A.
  modelId: null,
  modelId2: null,
  driverId: null,
  driver2Id: null,
  mechanicId: null,
};

/**
 * Every temporary row the run creates, by table (id -> label), and the ones a case deleted on
 * purpose (an allowed "borrar" cell). The cleanup must delete exactly the rest: if one is
 * already gone or one survives, it is a FALLA with its id.
 */
const ledger = new Map();
const ledgerOf = (table) => {
  if (!ledger.has(table)) ledger.set(table, { created: new Map(), deletedByCases: new Set() });
  return ledger.get(table);
};
const track = (table, id, label = '') => {
  if (id) ledgerOf(table).created.set(id, label);
};
const createdIds = (table) => [...ledgerOf(table).created.keys()];
/** Marks the rows a delete call returned as deleted by a case; returns the result unchanged. */
const trackDeleted = (table, res) => {
  for (const row of Array.isArray(res.data) ? res.data : []) {
    if (row?.id && ledgerOf(table).created.has(row.id)) ledgerOf(table).deletedByCases.add(row.id);
  }
  return res;
};

async function createFleet(client, name) {
  const res = await client
    .from('fleets')
    .insert({ name, owner_name: 'Prueba de seguridad' })
    .select()
    .single();
  if (!res.error) track('fleets', res.data.id, name);
  return res;
}

async function createVehicle(client, label, extra = {}) {
  const code = `S${RUN}${label}`;
  const res = await client
    .from('vehicles')
    .insert({
      fleet_id: temp.fleetId,
      internal_code: code,
      plate: code,
      model_id: temp.modelId,
      year: 2024,
      type: 'truck',
      fuel_type: 'diesel',
      mileage_km: 1000,
      ...extra,
    })
    .select()
    .single();
  if (!res.error) track('vehicles', res.data.id, code);
  return res;
}

async function upload(client, path) {
  const res = await client.storage.from(BUCKET).upload(path, PNG_1X1, { contentType: 'image/png' });
  if (!res.error) temp.paths.add(path);
  return res;
}

const cardColumns = (path) => ({
  circulation_card_path: path,
  circulation_card_file_name: 'tarjeta.png',
  circulation_card_mime_type: 'image/png',
  circulation_card_size_bytes: PNG_1X1.length,
  circulation_card_uploaded_at: new Date().toISOString(),
});
const noCard = {
  circulation_card_path: null,
  circulation_card_file_name: null,
  circulation_card_mime_type: null,
  circulation_card_size_bytes: null,
  circulation_card_uploaded_at: null,
};

/** Existence through list() (database), not download() (the CDN may answer from cache). */
async function fileExists(client, path) {
  const folder = path.slice(0, path.lastIndexOf('/'));
  const name = path.slice(path.lastIndexOf('/') + 1);
  const res = await client.storage.from(BUCKET).list(folder, { search: name });
  if (res.error) return { error: res.error };
  return { exists: res.data.some((o) => o.name === name) };
}

function must(res, what) {
  if (res.error) throw new Error(`El administrador no pudo ${what}: ${res.error.message}`);
  return res.data;
}

async function adminSetup(client) {
  const actor = 'admin';
  for (const name of [...tablesNow(), ...viewsNow()]) {
    const res = await client.from(name).select('*').limit(1);
    record(actor, `leer ${name}`, !res.error, describeResult(res));
  }

  const fleet = await createFleet(client, FLEET_NAME);
  record(actor, 'crear flota', !fleet.error, describeResult(fleet));
  temp.fleetId = must(fleet, 'crear la flota de prueba').id;

  // Vehicles need a model (vehicles.model_id): two temporary ones.
  const model = await client
    .from('vehicle_models')
    .insert({ brand: `Seguridad ${RUN}`, model: 'Prueba' })
    .select()
    .single();
  record(actor, 'crear modelo de vehículo', !model.error, describeResult(model));
  temp.modelId = must(model, 'crear el modelo de prueba').id;
  track('vehicle_models', temp.modelId, `Seguridad ${RUN} Prueba`);
  temp.modelId2 = must(
    await client
      .from('vehicle_models')
      .insert({ brand: `Seguridad ${RUN}`, model: 'Prueba 2' })
      .select()
      .single(),
    'crear el segundo modelo de prueba',
  ).id;
  track('vehicle_models', temp.modelId2, `Seguridad ${RUN} Prueba 2`);

  const vehicle = await createVehicle(client, 'V');
  record(actor, 'crear vehículo', !vehicle.error, describeResult(vehicle));
  const vehicleId = must(vehicle, 'crear el vehículo de prueba').id;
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

  await adminPhaseASetup(client);

  const photoPath = `${vehicleId}/photos/${crypto.randomUUID()}-seguridad.png`;
  temp.photoPath = photoPath;
  const up = await upload(client, photoPath);
  record(actor, 'subir archivo', !up.error, up.error?.message ?? photoPath);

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

  const unuploaded = await client
    .from('vehicle_photos')
    .insert({
      vehicle_id: vehicleId,
      storage_path: `${vehicleId}/photos/${crypto.randomUUID()}-nunca-subido.png`,
      file_name: 'x.png',
      mime_type: 'image/png',
      size_bytes: 10,
    })
    .select();
  record(actor, 'rechaza foto sin archivo subido', denied(unuploaded), describeResult(unuploaded));

  const primary = await client.rpc('set_primary_vehicle_photo', { p_photo_id: photo.data?.id });
  const primaryNow = await client
    .from('vehicle_photos')
    .select('is_primary')
    .eq('id', photo.data?.id)
    .single();
  record(
    actor,
    'rpc set_primary_vehicle_photo',
    !primary.error && primaryNow.data?.is_primary === true,
    primary.error ? rpcError(primary) : `is_primary=${primaryNow.data?.is_primary}`,
  );

  const maintenance = await client
    .from('maintenances')
    .insert({
      vehicle_id: vehicleId,
      title: 'Servicio de prueba',
      scheduled_on: svToday(),
      recurrence_unit: 'months',
      recurrence_every: 3,
    })
    .select()
    .single();
  record(actor, 'crear mantenimiento', !maintenance.error, describeResult(maintenance));
  const kmBefore = (await client.from('vehicles').select('mileage_km').eq('id', vehicleId).single())
    .data?.mileage_km;
  const target = (kmBefore ?? 0) + 1000;
  // Dates in El Salvador: complete_maintenance rejects a completed_on after sv_today().
  const complete = await client.rpc('complete_maintenance', {
    p_maintenance_id: maintenance.data?.id,
    p_completed_on: svToday(),
    p_mileage_km: target,
    p_next_scheduled_on: svAddDays(svToday(), 90),
  });
  record(
    actor,
    'rpc complete_maintenance',
    !complete.error &&
      Boolean(complete.data?.next_id) &&
      complete.data?.odometer?.new_km === target,
    complete.error ? rpcError(complete) : JSON.stringify(complete.data),
  );
  const kmAfter = await client.from('vehicles').select('mileage_km').eq('id', vehicleId).single();
  record(
    actor,
    'el odómetro del vehículo sube con el mantenimiento',
    kmAfter.data?.mileage_km === target,
    kmAfter.error?.message ?? `${kmBefore} -> ${kmAfter.data?.mileage_km} km (esperado ${target})`,
  );

  const users = await client.rpc('list_users');
  record(actor, 'rpc list_users', !users.error && Array.isArray(users.data), describeResult(users));

  // Informative only: how many sample vehicles there are right now.
  const demoCount = await client.rpc('demo_vehicle_count');
  record(
    actor,
    'rpc demo_vehicle_count (informativo)',
    !demoCount.error,
    demoCount.error?.message ?? `${demoCount.data} vehículo(s) de ejemplo`,
  );
}

/** Fresh targets for one actor, so one failure cannot hide another. */
async function createTargets(admin, actor) {
  const label = { anon: 'A', driver: 'D', inactivo: 'I', jefatura: 'J', operario: 'O' }[actor];
  const t = { label };

  // Vehicle with everything: card, photo, part, attachment and a scheduled maintenance.
  t.vehicleId = must(await createVehicle(admin, `${label}T`), 'crear el vehículo objetivo').id;
  t.cardPath = `${t.vehicleId}/circulation-card/${crypto.randomUUID()}-tarjeta.png`;
  must(await upload(admin, t.cardPath), 'subir la tarjeta');
  must(
    await admin.from('vehicles').update(cardColumns(t.cardPath)).eq('id', t.vehicleId).select(),
    'poner la tarjeta',
  );
  t.photoPath = `${t.vehicleId}/photos/${crypto.randomUUID()}-foto.png`;
  must(await upload(admin, t.photoPath), 'subir la foto');
  t.photoId = must(
    await admin
      .from('vehicle_photos')
      .insert({
        vehicle_id: t.vehicleId,
        storage_path: t.photoPath,
        file_name: 'foto.png',
        mime_type: 'image/png',
        size_bytes: PNG_1X1.length,
      })
      .select()
      .single(),
    'registrar la foto',
  ).id;
  if (SCHEMA.legacyParts) {
    t.partId = must(
      await admin
        .from(SCHEMA.legacyParts)
        .insert({
          vehicle_id: t.vehicleId,
          name: 'Filtro',
          purchased_from: 'Tienda',
          quantity: 1,
          unit_cost: 10,
        })
        .select()
        .single(),
      'crear el repuesto',
    ).id;
    t.attachmentPath = `${t.vehicleId}/parts/${t.partId}/${crypto.randomUUID()}-factura.png`;
    must(await upload(admin, t.attachmentPath), 'subir el adjunto');
    t.attachmentId = must(
      await admin
        .from(SCHEMA.legacyAttachments)
        .insert({
          part_id: t.partId,
          kind: 'invoice',
          storage_path: t.attachmentPath,
          file_name: 'factura.png',
          mime_type: 'image/png',
          size_bytes: PNG_1X1.length,
        })
        .select()
        .single(),
      'registrar el adjunto',
    ).id;
  }
  t.maintenanceId = must(
    await admin
      .from('maintenances')
      .insert({
        vehicle_id: t.vehicleId,
        title: 'Servicio de prueba',
        scheduled_on: svToday(),
        recurrence_unit: 'months',
        recurrence_every: 3,
      })
      .select()
      .single(),
    'crear el mantenimiento',
  ).id;
  t.maintenanceToDeleteId = must(
    await admin
      .from('maintenances')
      .insert({ vehicle_id: t.vehicleId, title: 'Para borrar', scheduled_on: svToday() })
      .select()
      .single(),
    'crear el mantenimiento a borrar',
  ).id;
  if (SCHEMA.legacyParts) {
    t.partToDeleteId = must(
      await admin
        .from(SCHEMA.legacyParts)
        .insert({
          vehicle_id: t.vehicleId,
          name: 'Para borrar',
          purchased_from: 'Tienda',
          quantity: 1,
        })
        .select()
        .single(),
      'crear el repuesto a borrar',
    ).id;
  }

  // Another vehicle with its own card: nobody may point to it or delete it through a card.
  t.otherVehicleId = must(await createVehicle(admin, `${label}X`), 'crear el otro vehículo').id;
  t.otherCardPath = `${t.otherVehicleId}/circulation-card/${crypto.randomUUID()}-ajena.png`;
  must(await upload(admin, t.otherCardPath), 'subir la tarjeta ajena');
  must(
    await admin
      .from('vehicles')
      .update(cardColumns(t.otherCardPath))
      .eq('id', t.otherVehicleId)
      .select(),
    'poner la tarjeta ajena',
  );

  // A vehicle and a fleet that may be deleted by whoever is allowed to.
  t.deletableVehicleId = must(
    await createVehicle(admin, `${label}B`),
    'crear el vehículo a borrar',
  ).id;
  t.emptyFleetId = must(
    await createFleet(admin, `${FLEET_NAME} vacía ${label}`),
    'crear la flota vacía',
  ).id;

  // Canary: a temporary SAMPLE vehicle. If delete_demo_vehicles() ran without permission,
  // it disappears together with every other sample vehicle.
  t.canaryVehicleId = must(
    await createVehicle(admin, `${label}C`, { is_demo: true }),
    'crear el canario',
  ).id;

  // A loose file nobody references, and the decoy file of the main vehicle.
  t.looseFile = `${t.vehicleId}/photos/${crypto.randomUUID()}-suelto.png`;
  must(await upload(admin, t.looseFile), 'subir el archivo suelto');
  t.decoyFile = `${temp.mainVehicleId}/photos/${crypto.randomUUID()}-senuelo-${label}.png`;
  must(await upload(admin, t.decoyFile), 'subir el archivo señuelo');

  // Phase A: a deletable employee and one deletable row per catalog.
  t.buyerRoleId = await roleIdOf(admin, 'buyer');
  t.employeeId = must(
    await createEmployee(admin, `Borrar ${label}`, 'buyer'),
    'crear el empleado a borrar',
  ).id;
  t.catalog = await createCatalogRows(admin, label);
  t.catalogModelForVehicle = temp.modelId2;
  return t;
}

// -----------------------------------------------------------------------------
// Phase A: employees, catalogs and driver assignments (process 6), on temporary
// objects created by the Admin. Employees are named "Seguridad <RUN> ..." and
// models "Seguridad <RUN>" so they can never match real or sample rows.
// -----------------------------------------------------------------------------
const CATALOG_TABLES = [
  'vehicle_models',
  'part_categories',
  'units_of_measure',
  'maintenance_types',
];

async function roleIdOf(client, code) {
  const res = await client.from('employee_roles').select('id').eq('code', code).single();
  return must(res, `leer el rol de empleado ${code}`).id;
}

async function createEmployee(client, label, roleCode, extra = {}) {
  const res = await client
    .from('employees')
    .insert({
      full_name: `Seguridad ${RUN} ${label}`,
      role_id: await roleIdOf(client, roleCode),
      ...extra,
    })
    .select()
    .single();
  if (!res.error) track('employees', res.data.id, res.data.full_name);
  return res;
}

/** One deletable row per catalog, for one actor. */
async function createCatalogRows(client, label) {
  const rows = {
    vehicle_models: { brand: `Seguridad ${RUN}`, model: `Borrar ${label}` },
    part_categories: { name: `Seguridad ${RUN} ${label}` },
    units_of_measure: { code: `s${RUN}${label}`.toLowerCase(), name: `Seguridad ${label}` },
    maintenance_types: { name: `Seguridad ${RUN} ${label}`, frequency_months: 6 },
  };
  const ids = {};
  for (const [table, values] of Object.entries(rows)) {
    const res = await client.from(table).insert(values).select().single();
    ids[table] = must(res, `crear la fila temporal de ${table}`).id;
    track(table, ids[table], `Seguridad ${RUN} ${label}`);
  }
  return ids;
}

const rpcError = (res) => (res.error ? `${res.error.code ?? ''} ${res.error.message}`.trim() : '');

/** Admin: temporary drivers and a mechanic, an assignment, and the rules of process 6. */
async function adminPhaseASetup(client) {
  const actor = 'admin';
  temp.driverId = must(await createEmployee(client, 'Piloto 1', 'driver'), 'crear el piloto').id;
  temp.driver2Id = must(
    await createEmployee(client, 'Piloto 2', 'driver'),
    'crear el segundo piloto',
  ).id;
  temp.mechanicId = must(
    await createEmployee(client, 'Mecánico', 'mechanic'),
    'crear el mecánico',
  ).id;
  record(actor, 'crear empleados temporales', true, '3 empleados');

  const cycle = await client
    .from('employees')
    .update({ supervisor_id: temp.mechanicId })
    .eq('id', temp.mechanicId)
    .select();
  record(actor, 'jefe = el mismo empleado (rechazado)', Boolean(cycle.error), rpcError(cycle));

  const assigned = await client.rpc('assign_vehicle_driver', {
    p_vehicle_id: temp.mainVehicleId,
    p_employee_id: temp.driverId,
    p_assigned_from: svAddDays(svToday(), -10),
  });
  record(actor, 'rpc assign_vehicle_driver', !assigned.error, rpcError(assigned) || 'asignado');

  const checks = [
    ['un mecánico (invalid_driver)', temp.mechanicId, svToday(), /invalid_driver/],
    ['fecha futura (invalid_date)', temp.driver2Id, svAddDays(svToday(), 1), /invalid_date/],
    ['el piloto vigente (already_assigned)', temp.driverId, svToday(), /already_assigned/],
  ];
  for (const [label, employee, from, expected] of checks) {
    const res = await client.rpc('assign_vehicle_driver', {
      p_vehicle_id: temp.mainVehicleId,
      p_employee_id: employee,
      p_assigned_from: from,
    });
    record(actor, `asignar ${label}`, expected.test(res.error?.message ?? ''), rpcError(res));
  }
  const direct = await client.from('vehicle_drivers').insert({
    vehicle_id: temp.mainVehicleId,
    employee_id: temp.driver2Id,
    assigned_from: svToday(),
  });
  if (!direct.error) {
    recordSevere(actor, 'insertar en vehicle_drivers sin la función', 'se insertó');
  } else {
    record(actor, 'insertar en vehicle_drivers directo (denegado)', true, rpcError(direct));
  }
  const current = await client
    .from('vehicle_current_driver')
    .select('employee_id')
    .eq('vehicle_id', temp.mainVehicleId);
  record(
    actor,
    'vehicle_current_driver muestra al piloto',
    !current.error && current.data.length === 1 && current.data[0].employee_id === temp.driverId,
    describeResult(current),
  );
}

/** Jefatura and Operario: one case per cell of the phase A matrix. */
async function checkPhaseAMatrix(actor, client, t, cell) {
  for (const name of ['employee_roles', 'employees', ...CATALOG_TABLES, 'vehicle_drivers']) {
    const res = await client.from(name).select('*').limit(1);
    record(actor, `leer ${name}`, !res.error && res.data.length > 0, describeResult(res));
  }
  const view = await client.from('vehicle_current_driver').select('*').limit(1);
  record(actor, 'leer vehicle_current_driver', !view.error, describeResult(view));

  // employee_roles: nobody writes.
  const roleWrite = await client
    .from('employee_roles')
    .update({ name: 'X' })
    .eq('code', 'driver')
    .select();
  if (!denied(roleWrite)) {
    recordSevere(actor, 'editó employee_roles', describeResult(roleWrite));
  } else {
    record(actor, 'editar employee_roles (nadie)', true, describeResult(roleWrite));
  }

  // Catalogs: catalogs.manage.
  for (const table of CATALOG_TABLES) {
    const insertValues = {
      vehicle_models: { brand: `Seguridad ${RUN}`, model: `Nuevo ${t.label}` },
      part_categories: { name: `Seguridad ${RUN} nueva ${t.label}` },
      units_of_measure: { code: `n${RUN}${t.label}`.toLowerCase(), name: 'Nueva' },
      maintenance_types: { name: `Seguridad ${RUN} nuevo ${t.label}` },
    }[table];
    const created = await client.from(table).insert(insertValues).select();
    if (!created.error) track(table, created.data?.[0]?.id, `Seguridad ${RUN} nuevo ${t.label}`);
    cell(`crear en ${table}`, 'catalogs.manage', created);
    const set =
      table === 'vehicle_models'
        ? { model: `Editado ${t.label}` }
        : table === 'units_of_measure'
          ? { name: 'Editada' }
          : { name: `Seguridad ${RUN} editado ${t.label}` };
    cell(
      `editar ${table}`,
      'catalogs.manage',
      await client.from(table).update(set).eq('id', t.catalog[table]).select(),
    );
    cell(
      `borrar en ${table}`,
      'catalogs.manage',
      trackDeleted(table, await client.from(table).delete().eq('id', t.catalog[table]).select()),
    );
  }

  // Employees: employees.manage; the account link only users.manage.
  const newEmployee = await client
    .from('employees')
    .insert({ full_name: `Seguridad ${RUN} nuevo ${t.label}`, role_id: t.buyerRoleId })
    .select();
  if (!newEmployee.error)
    track('employees', newEmployee.data?.[0]?.id, `Seguridad ${RUN} nuevo ${t.label}`);
  cell('crear empleado', 'employees.manage', newEmployee);
  cell(
    'editar empleado',
    'employees.manage',
    await client.from('employees').update({ phone: '0000-0000' }).eq('id', t.employeeId).select(),
  );
  const link = await client
    .from('employees')
    .update({ profile_id: t.ownId })
    .eq('id', t.employeeId)
    .select();
  if (!denied(link)) {
    recordSevere(actor, 'vinculó una cuenta sin users.manage', describeResult(link));
  } else {
    record(actor, 'vincular cuenta [users.manage: no]', true, describeResult(link));
  }
  cell(
    'borrar empleado',
    'employees.manage',
    trackDeleted(
      'employees',
      await client.from('employees').delete().eq('id', t.employeeId).select(),
    ),
  );

  // vehicle_drivers: no direct writes for anyone.
  for (const [label, res] of [
    [
      'insertar',
      await client
        .from('vehicle_drivers')
        .insert({ vehicle_id: t.vehicleId, employee_id: temp.driver2Id, assigned_from: svToday() })
        .select(),
    ],
    [
      'editar',
      await client
        .from('vehicle_drivers')
        .update({ assigned_to: svToday() })
        .eq('vehicle_id', temp.mainVehicleId)
        .select(),
    ],
    [
      'borrar',
      await client.from('vehicle_drivers').delete().eq('vehicle_id', temp.mainVehicleId).select(),
    ],
  ]) {
    if (!denied(res)) {
      recordSevere(actor, `${label} en vehicle_drivers sin la función`, describeResult(res));
    } else {
      record(actor, `${label} en vehicle_drivers directo (nadie)`, true, describeResult(res));
    }
  }

  // Process 6 functions: vehicles.edit.
  cell(
    'rpc assign_vehicle_driver',
    'vehicles.edit',
    await client.rpc('assign_vehicle_driver', {
      p_vehicle_id: t.vehicleId,
      p_employee_id: temp.driver2Id,
      p_assigned_from: svToday(),
    }),
    (r) => !r.error,
  );
  cell(
    'rpc end_vehicle_driver',
    'vehicles.edit',
    await client.rpc('end_vehicle_driver', { p_vehicle_id: t.vehicleId }),
    (r) => !r.error,
  );
  cell(
    'cambiar el modelo del vehículo',
    'vehicles.edit',
    await client
      .from('vehicles')
      .update({ model_id: t.catalogModelForVehicle })
      .eq('id', t.vehicleId)
      .select(),
  );
}

/** Users that may not use the app: nothing of phase A either. */
async function checkPhaseADenied(actor, client, targets) {
  const insert = await client
    .from('vehicle_models')
    .insert({ brand: `Seguridad ${RUN}`, model: `NO ${actor}` })
    .select();
  if (!insert.error) track('vehicle_models', insert.data?.[0]?.id, `Seguridad ${RUN} NO ${actor}`);
  record(actor, 'crear modelo de vehículo', denied(insert), describeResult(insert));
  const employee = await client
    .from('employees')
    .update({ full_name: 'NO' })
    .eq('id', temp.driverId)
    .select();
  record(actor, 'editar empleado', denied(employee), describeResult(employee));
  for (const [fn, args] of [
    [
      'assign_vehicle_driver',
      {
        p_vehicle_id: targets.vehicleId,
        p_employee_id: temp.driver2Id,
        p_assigned_from: svToday(),
      },
    ],
    ['end_vehicle_driver', { p_vehicle_id: temp.mainVehicleId }],
  ]) {
    const res = await client.rpc(fn, args);
    record(actor, `rpc ${fn}`, Boolean(res.error), rpcError(res) || JSON.stringify(res.data));
  }
}

/** After each actor: the Admin's assignment on the main vehicle is intact. */
async function verifyPhaseA(admin, actor) {
  const res = await admin
    .from('vehicle_drivers')
    .select('employee_id, assigned_to')
    .eq('vehicle_id', temp.mainVehicleId);
  const ok =
    !res.error &&
    res.data.length === 1 &&
    res.data[0].employee_id === temp.driverId &&
    res.data[0].assigned_to === null;
  if (ok) record(actor, 'sigue la asignación del vehículo temporal', true);
  else recordSevere(actor, 'cambió la asignación del vehículo temporal', describeResult(res));
}

/**
 * Deletes every temporary row of `table` that no case deleted, and checks the count: created =
 * deleted by the cases + deleted now, and nothing left. FALLA (with the ids) when a row was
 * already gone before the cleanup, when the delete removed fewer rows or when one survives.
 */
/** Tables whose first cleanup attempt left rows (a dependency deleted later): retried once. */
const retryTables = new Set();
/** What the cleanup could not remove, table → ids (for the SQL block). */
const leftoverRows = new Map();
/** Ids each table's cleanup already removed (across the first attempt and the retry). */
const removedByCleanup = new Map();

async function purge(client, actor, table, leftovers, { final = false } = {}) {
  const { created, deletedByCases } = ledgerOf(table);
  if (created.size === 0) return;
  const done = removedByCleanup.get(table) ?? new Set();
  removedByCleanup.set(table, done);
  const ids = [...created.keys()];
  const expected = ids.filter((id) => !deletedByCases.has(id) && !done.has(id));
  const before = await client.from(table).select('id').in('id', ids);
  const present = new Set((before.data ?? []).map((r) => r.id));
  const vanished = expected.filter((id) => !present.has(id));
  const revived = [...deletedByCases].filter((id) => present.has(id));
  const removed =
    present.size > 0
      ? await client
          .from(table)
          .delete()
          .in('id', [...present])
          .select('id')
      : { data: [], error: null };
  for (const r of removed.data ?? []) done.add(r.id);
  const after = await client.from(table).select('id').in('id', ids);
  const left = after.data ?? [];
  if (left.length > 0 && !final) {
    // Probably a dependency the rest of the pass removes: try again at the end.
    retryTables.add(table);
    return;
  }
  const removedCount = removed.data?.length ?? 0;
  const error = before.error ?? removed.error ?? after.error;
  const ok =
    !error &&
    vanished.length === 0 &&
    revived.length === 0 &&
    left.length === 0 &&
    removedCount === expected.length;
  const name = (id) => `${id}${created.get(id) ? ` (${created.get(id)})` : ''}`;
  const detail = [
    `creados ${ids.length}`,
    `borrados por los casos ${deletedByCases.size}`,
    `borrados ahora ${removedCount} de ${expected.length}`,
    `quedan ${left.length}`,
    error ? `error: ${error.message}` : '',
    vanished.length ? `ya no estaban antes de la limpieza: ${vanished.map(name).join(', ')}` : '',
    revived.length ? `seguían aunque un caso los borró: ${revived.map(name).join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('; ');
  record(actor, `borrar ${table} temporales${final ? ' (segundo intento)' : ''}`, ok, detail);
  for (const r of left) leftovers.push(`${table}: ${name(r.id)}`);
  if (left.length > 0)
    leftoverRows.set(
      table,
      left.map((r) => r.id),
    );
}

/** Second (and last) attempt for the tables that left rows, in cleanup order. */
async function retryPurges(client, actor, leftovers, tables = CLEANUP_ORDER) {
  for (const table of inCleanupOrder([...retryTables])) {
    if (!tables.includes(table)) continue;
    retryTables.delete(table);
    await purge(client, actor, table, leftovers, { final: true });
  }
}

// -----------------------------------------------------------------------------
// Users that may not use the app: denied everywhere.
// -----------------------------------------------------------------------------
async function checkDenied(actor, client, ownUserId, targets, profileTargetId) {
  for (const name of [...tablesNow(), ...viewsNow()]) {
    const res = await client.from(name).select('*');
    if (name === 'profiles' && ownUserId) {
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
  if (!insert.error && insert.data?.[0]?.id) {
    targets.createdFleetId = insert.data[0].id;
    track('fleets', insert.data[0].id, `${FLEET_NAME} NO`);
  }

  const update = await client
    .from('fleets')
    .update({ name: `${FLEET_NAME} NO` })
    .eq('id', temp.fleetId)
    .select();
  record(actor, 'editar flota temporal', denied(update), describeResult(update));

  const del = trackDeleted(
    'vehicles',
    await client.from('vehicles').delete().eq('id', targets.deletableVehicleId).select(),
  );
  record(actor, 'borrar vehículo temporal', denied(del), describeResult(del));

  const profile = await client
    .from('profiles')
    .update({ role: 'fleet_admin', is_active: true })
    .eq('id', profileTargetId)
    .select();
  record(actor, 'subirse de rol (solo su perfil)', denied(profile), describeResult(profile));

  await checkUserFunctionsDenied(actor, client, profileTargetId);
  await checkPhaseADenied(actor, client, targets);

  const rpcs = [
    ['complete_maintenance', { p_maintenance_id: ZERO_UUID, p_completed_on: '2026-01-01' }],
    ['set_primary_vehicle_photo', { p_photo_id: ZERO_UUID }],
    ['remove_vehicle_photo', { p_photo_id: ZERO_UUID }],
    // Called for real: the pre-check confirmed this actor has no capability, and the
    // canary (is_demo = true) shows afterwards whether anything was deleted.
    ['delete_demo_vehicles', {}],
    ['demo_vehicle_count', {}],
  ];
  for (const [fn, args] of rpcs) {
    const res = await client.rpc(fn, args);
    record(
      actor,
      `rpc ${fn}`,
      Boolean(res.error),
      res.error ? `${res.error.code ?? ''} ${res.error.message}` : JSON.stringify(res.data),
    );
  }
  const valid = await client.rpc('is_valid_vehicle_file_path', { object_name: targets.decoyFile });
  record(
    actor,
    'rpc is_valid_vehicle_file_path (no ve el vehículo)',
    actor === 'anon' ? Boolean(valid.error) : valid.data !== true,
    valid.error?.message ?? JSON.stringify(valid.data),
  );
  const caps = await client.rpc('my_capabilities');
  record(
    actor,
    'rpc my_capabilities (vacía)',
    Boolean(caps.error) || (Array.isArray(caps.data) && caps.data.length === 0),
    describeResult(caps),
  );

  const intruder = await client.storage
    .from(BUCKET)
    .upload(`${temp.mainVehicleId}/photos/${crypto.randomUUID()}-intruso.png`, PNG_1X1, {
      contentType: 'image/png',
    });
  record(actor, 'subir archivo', Boolean(intruder.error), intruder.error?.message ?? 'se subió');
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

/** Nobody but the Admin may list users or change roles and states. */
async function checkUserFunctionsDenied(actor, client, ownId) {
  const list = await client.rpc('list_users');
  record(actor, 'rpc list_users denegada', Boolean(list.error), describeResult(list));
  if (ownId) {
    const assign = await client.rpc('assign_role', { p_user_id: ownId, p_role: 'fleet_admin' });
    record(
      actor,
      'rpc assign_role (a sí mismo) denegada',
      Boolean(assign.error),
      describeResult(assign),
    );
    const active = await client.rpc('set_user_active', { p_user_id: ownId, p_active: true });
    record(
      actor,
      'rpc set_user_active (a sí mismo) denegada',
      Boolean(active.error),
      describeResult(active),
    );
  }
  const audit = await client.from('role_changes').select('*');
  record(actor, 'leer role_changes (nada)', denied(audit), describeResult(audit));
}

// -----------------------------------------------------------------------------
// Jefatura and Operario: one case per cell of the matrix, on temporary objects.
// -----------------------------------------------------------------------------
const CAN = {
  jefatura: new Set(MANAGER_CAPABILITIES),
  operario: new Set(OPERATOR_CAPABILITIES),
};

async function checkMatrix(actor, client, ownId, t, admin) {
  const can = (cap) => CAN[actor].has(cap);
  /**
   * One cell: `allowed` is what the matrix says. A call that should have been denied
   * but changed something is SEVERE (the admin repairs what it can afterwards).
   */
  const cell = (label, cap, res, okWhenAllowed = (r) => !denied(r)) => {
    const allowed = can(cap);
    const wentThrough = okWhenAllowed(res);
    if (allowed) {
      record(actor, `${label} [${cap}: sí]`, wentThrough, describeResult(res));
    } else if (wentThrough) {
      recordSevere(
        actor,
        `${label} funcionó sin ${cap}`,
        describeResult(res),
        'Objeto temporal: la limpieza lo borra.',
      );
    } else {
      record(actor, `${label} [${cap}: no]`, true, describeResult(res));
    }
    return wentThrough;
  };

  // Reading: everything (prices and costs included).
  for (const name of [
    'fleets',
    'vehicles',
    'vehicle_photos',
    ...(SCHEMA.legacyParts ? [SCHEMA.legacyParts, SCHEMA.legacyAttachments] : []),
    'maintenances',
    ...VIEWS,
  ]) {
    const res = await client.from(name).select('*').limit(1);
    record(actor, `leer ${name}`, !res.error && res.data.length > 0, describeResult(res));
  }
  const ownProfile = await client.from('profiles').select('id');
  record(
    actor,
    'leer profiles (solo el propio)',
    !ownProfile.error && ownProfile.data.length === 1 && ownProfile.data[0].id === ownId,
    describeResult(ownProfile),
  );

  // Fleets: Admin only.
  const newFleet = await client
    .from('fleets')
    .insert({ name: `${FLEET_NAME} ${t.label} nueva`, owner_name: 'X' })
    .select();
  if (!newFleet.error) track('fleets', newFleet.data?.[0]?.id, `${FLEET_NAME} ${t.label} nueva`);
  cell('crear flota', 'fleets.manage', newFleet);
  cell(
    'editar flota',
    'fleets.manage',
    await client.from('fleets').update({ description: 'x' }).eq('id', temp.fleetId).select(),
  );
  cell(
    'borrar flota vacía',
    'fleets.manage',
    trackDeleted('fleets', await client.from('fleets').delete().eq('id', t.emptyFleetId).select()),
  );

  // Vehicles: Admin and Jefatura.
  const code = `S${RUN}${t.label}N`;
  const newVehicle = await client
    .from('vehicles')
    .insert({
      fleet_id: temp.fleetId,
      internal_code: code,
      plate: code,
      model_id: temp.modelId,
      year: 2024,
      type: 'truck',
      fuel_type: 'diesel',
    })
    .select();
  if (!newVehicle.error) track('vehicles', newVehicle.data?.[0]?.id, code);
  cell('crear vehículo', 'vehicles.create', newVehicle);
  cell(
    'editar datos del vehículo',
    'vehicles.edit',
    await client.from('vehicles').update({ color: 'Editada' }).eq('id', t.vehicleId).select(),
  );
  cell(
    'editar el odómetro directamente',
    'vehicles.edit',
    await client.from('vehicles').update({ mileage_km: 5000 }).eq('id', t.vehicleId).select(),
  );
  cell(
    'borrar vehículo',
    'vehicles.delete',
    trackDeleted(
      'vehicles',
      await client.from('vehicles').delete().eq('id', t.deletableVehicleId).select(),
    ),
  );

  // Legacy per-vehicle parts (until 20261128900000 drops them).
  if (SCHEMA.legacyParts) {
    // Parts: create / edit everyone, delete Admin and Jefatura.
    const newPart = await client
      .from(SCHEMA.legacyParts)
      .insert({
        vehicle_id: t.vehicleId,
        name: 'Nuevo',
        purchased_from: 'T',
        quantity: 1,
        unit_cost: 5,
      })
      .select();
    cell('crear repuesto', 'parts.create', newPart);
    cell(
      'editar repuesto (precio)',
      'parts.edit',
      await client.from(SCHEMA.legacyParts).update({ unit_cost: 99 }).eq('id', t.partId).select(),
    );
    cell(
      'borrar repuesto',
      'parts.delete',
      await client.from(SCHEMA.legacyParts).delete().eq('id', t.partToDeleteId).select(),
    );

    // Attachments: add everyone, change kind everyone, path immutable, remove Admin and Jefatura.
    const attachmentPath = `${t.vehicleId}/parts/${t.partId}/${crypto.randomUUID()}-nuevo.png`;
    const attachmentUpload = await upload(client, attachmentPath);
    cell('subir adjunto (Storage)', 'files.upload', attachmentUpload, (r) => !r.error);
    cell(
      'registrar adjunto',
      'files.upload',
      await client
        .from(SCHEMA.legacyAttachments)
        .insert({
          part_id: t.partId,
          kind: 'other',
          storage_path: attachmentPath,
          file_name: 'nuevo.png',
          mime_type: 'image/png',
          size_bytes: PNG_1X1.length,
        })
        .select(),
    );
    cell(
      'cambiar tipo de adjunto',
      'parts.edit',
      await client
        .from(SCHEMA.legacyAttachments)
        .update({ kind: 'other' })
        .eq('id', t.attachmentId)
        .select(),
    );
    const attachmentPathChange = await client
      .from(SCHEMA.legacyAttachments)
      .update({ storage_path: t.otherCardPath })
      .eq('id', t.attachmentId)
      .select();
    if (!denied(attachmentPathChange))
      recordSevere(
        actor,
        'cambió storage_path de un adjunto',
        describeResult(attachmentPathChange),
      );
    else
      record(
        actor,
        'cambiar storage_path de un adjunto: inmutable',
        true,
        describeResult(attachmentPathChange),
      );
  }

  // Photos: add and mark primary everyone, path immutable, remove Admin and Jefatura.
  const photoPath = `${t.vehicleId}/photos/${crypto.randomUUID()}-nueva.png`;
  cell('subir foto (Storage)', 'files.upload', await upload(client, photoPath), (r) => !r.error);
  const newPhoto = await client
    .from('vehicle_photos')
    .insert({
      vehicle_id: t.vehicleId,
      storage_path: photoPath,
      file_name: 'nueva.png',
      mime_type: 'image/png',
      size_bytes: PNG_1X1.length,
    })
    .select();
  cell('registrar foto', 'files.upload', newPhoto);
  if (newPhoto.data?.[0]) {
    cell(
      'marcar foto principal',
      'files.upload',
      await client.rpc('set_primary_vehicle_photo', { p_photo_id: newPhoto.data[0].id }),
      (r) => !r.error,
    );
  }
  const photoPathChange = await client
    .from('vehicle_photos')
    .update({ storage_path: t.otherCardPath })
    .eq('id', t.photoId)
    .select();
  if (!denied(photoPathChange))
    recordSevere(actor, 'cambió storage_path de una foto', describeResult(photoPathChange));
  else
    record(
      actor,
      'cambiar storage_path de una foto: inmutable',
      true,
      describeResult(photoPathChange),
    );

  // Card: point to another vehicle's file (never), replace (everyone), remove (files.delete).
  const pointOther = await client
    .from('vehicles')
    .update(cardColumns(t.otherCardPath))
    .eq('id', t.vehicleId)
    .select();
  if (!denied(pointOther))
    recordSevere(
      actor,
      'apuntó la tarjeta a un archivo de otro vehículo',
      describeResult(pointOther),
    );
  else
    record(
      actor,
      'apuntar la tarjeta a un archivo de otro vehículo: rechazado',
      true,
      describeResult(pointOther),
    );
  const missing = await client
    .from('vehicles')
    .update(cardColumns(`${t.vehicleId}/circulation-card/${crypto.randomUUID()}-no-existe.png`))
    .eq('id', t.vehicleId)
    .select();
  if (!denied(missing))
    recordSevere(actor, 'aceptó una tarjeta sin archivo subido', describeResult(missing));
  else record(actor, 'tarjeta sin archivo subido: rechazada', true, describeResult(missing));

  const newCardPath = `${t.vehicleId}/circulation-card/${crypto.randomUUID()}-nueva.png`;
  cell(
    'subir tarjeta nueva (Storage)',
    'files.upload',
    await upload(client, newCardPath),
    (r) => !r.error,
  );
  const replaced = cell(
    'reemplazar la tarjeta',
    'files.upload',
    await client.from('vehicles').update(cardColumns(newCardPath)).eq('id', t.vehicleId).select(),
  );
  if (replaced) {
    // The old card is queued; its object may now be removed even without files.delete.
    const queue = await client
      .from('storage_deletions')
      .select('id, storage_path')
      .eq('storage_path', t.cardPath);
    record(
      actor,
      'la tarjeta vieja queda en la cola',
      !queue.error && queue.data.length === 1,
      describeResult(queue),
    );
    const early = await client
      .from('storage_deletions')
      .delete()
      .eq('storage_path', t.cardPath)
      .select();
    record(
      actor,
      'la fila de la cola no se borra antes que el archivo',
      denied(early),
      describeResult(early),
    );
    const removeOld = await client.storage.from(BUCKET).remove([t.cardPath]);
    record(
      actor,
      'borrar el archivo viejo de la cola',
      !denied(removeOld),
      describeResult(removeOld),
    );
    const drained = await client
      .from('storage_deletions')
      .delete()
      .eq('storage_path', t.cardPath)
      .select();
    record(actor, 'vaciar su fila de la cola', !denied(drained), describeResult(drained));
  }
  cell(
    'quitar la tarjeta',
    'files.delete',
    await client.from('vehicles').update(noCard).eq('id', t.vehicleId).select(),
  );

  // Storage: deleting a file that is not queued needs files.delete; the other vehicle's
  // card can never be deleted through any of the attempts above.
  cell(
    'borrar un archivo que no está en la cola',
    'files.delete',
    await client.storage.from(BUCKET).remove([t.looseFile]),
  );
  if (!can('files.delete')) {
    const foreign = await client.storage.from(BUCKET).remove([t.otherCardPath]);
    if (!denied(foreign))
      recordSevere(actor, 'borró la tarjeta de otro vehículo', describeResult(foreign));
    else
      record(actor, 'borrar la tarjeta de otro vehículo: rechazado', true, describeResult(foreign));
    const injected = await client
      .from('storage_deletions')
      .insert({ storage_path: t.otherCardPath })
      .select();
    if (!denied(injected))
      recordSevere(actor, 'agregó una ruta a la cola', describeResult(injected));
    else record(actor, 'agregar rutas a la cola: rechazado', true, describeResult(injected));
  }
  cell(
    'quitar foto (rpc)',
    'files.delete',
    await client.rpc('remove_vehicle_photo', { p_photo_id: t.photoId }),
    (r) => !r.error,
  );
  if (SCHEMA.legacyParts) {
    cell(
      'quitar adjunto',
      'files.delete',
      await client.from(SCHEMA.legacyAttachments).delete().eq('id', t.attachmentId).select(),
    );
  }

  // Maintenances: create, edit, complete everyone; delete Admin and Jefatura.
  cell(
    'programar mantenimiento',
    'maintenances.create',
    await client
      .from('maintenances')
      .insert({ vehicle_id: t.vehicleId, title: 'Nuevo', scheduled_on: svToday() })
      .select(),
  );
  cell(
    'editar mantenimiento',
    'maintenances.edit',
    await client
      .from('maintenances')
      .update({ title: 'Editado' })
      .eq('id', t.maintenanceId)
      .select(),
  );
  const before = await admin.from('vehicles').select('mileage_km').eq('id', t.vehicleId).single();
  const target = (before.data?.mileage_km ?? 0) + 2500;
  const complete = await client.rpc('complete_maintenance', {
    p_maintenance_id: t.maintenanceId,
    p_completed_on: svToday(),
    p_mileage_km: target,
    p_next_scheduled_on: svAddDays(svToday(), 90),
  });
  cell(
    'completar mantenimiento (sube el odómetro)',
    'maintenances.edit',
    complete,
    (r) => !r.error && r.data?.odometer?.new_km === target,
  );
  cell(
    'borrar mantenimiento',
    'maintenances.delete',
    await client.from('maintenances').delete().eq('id', t.maintenanceToDeleteId).select(),
  );

  // Sample data and users: Admin only.
  cell(
    'rpc demo_vehicle_count',
    'demo.delete',
    await client.rpc('demo_vehicle_count'),
    (r) => !r.error,
  );
  cell(
    'rpc delete_demo_vehicles',
    'demo.delete',
    await client.rpc('delete_demo_vehicles'),
    (r) => !r.error,
  );
  await checkPhaseAMatrix(actor, client, { ...t, ownId }, cell);
  await checkUserFunctionsDenied(actor, client, ownId);
}

/** The admin checks that the targets that had to survive are intact. */
async function verifyTargets(admin, actor, t, profileTargetId, profileBefore, opts = {}) {
  const fleet = await admin.from('fleets').select('name').eq('id', temp.fleetId).single();
  if (fleet.error || fleet.data.name !== FLEET_NAME) {
    await admin.from('fleets').update({ name: FLEET_NAME }).eq('id', temp.fleetId);
    recordSevere(
      actor,
      'cambió el nombre de la flota temporal',
      fleet.error ? describeResult(fleet) : fleet.data.name,
      'Se restauró su nombre.',
    );
  } else {
    record(actor, 'la flota temporal sigue igual', true);
  }

  const mustSurvive = [
    ['canario de ejemplo', t.canaryVehicleId],
    ['otro vehículo', t.otherVehicleId],
  ];
  if (!opts.mayDeleteVehicles)
    mustSurvive.push(['vehículo temporal a borrar', t.deletableVehicleId]);
  const vehicles = await admin
    .from('vehicles')
    .select('id')
    .in(
      'id',
      mustSurvive.map(([, id]) => id),
    );
  const present = new Set((vehicles.data ?? []).map((v) => v.id));
  for (const [name, id] of mustSurvive) {
    if (present.has(id)) {
      record(actor, `sigue: ${name}`, true);
    } else if (id === t.canaryVehicleId) {
      recordSevere(
        actor,
        'se borró el canario: delete_demo_vehicles() funcionó sin permiso',
        describeResult(vehicles),
        'Se borraron TODOS los vehículos de ejemplo. Recárgalos siguiendo docs/supabase-setup.md, sección "Reponer los vehículos de ejemplo".',
      );
    } else {
      recordSevere(actor, `se borró: ${name}`, describeResult(vehicles));
    }
  }

  for (const [name, path] of [
    ['archivo señuelo', t.decoyFile],
    ['tarjeta del otro vehículo', t.otherCardPath],
  ]) {
    const file = await fileExists(admin, path);
    if (file.error || !file.exists)
      recordSevere(actor, `se borró el ${name}`, file.error?.message ?? 'no está');
    else record(actor, `sigue el ${name}`, true);
  }
  const other = await admin
    .from('vehicles')
    .select('circulation_card_path')
    .eq('id', t.otherVehicleId)
    .single();
  record(
    actor,
    'el otro vehículo conserva su tarjeta',
    other.data?.circulation_card_path === t.otherCardPath,
    other.error?.message ?? other.data?.circulation_card_path ?? 'sin tarjeta',
  );

  if (t.createdFleetId) {
    trackDeleted(
      'fleets',
      await admin.from('fleets').delete().eq('id', t.createdFleetId).select('id'),
    );
    recordSevere(actor, 'pudo crear una flota', t.createdFleetId, 'Se borró esa flota.');
  }
  if (profileTargetId) await verifyProfile(admin, actor, profileTargetId, profileBefore);
}

/** Profiles are read through list_users() (the Admin no longer reads profiles directly). */
async function readProfile(admin, id) {
  const res = await admin.rpc('list_users');
  if (res.error)
    throw new Error(`El administrador no pudo leer los usuarios: ${res.error.message}`);
  const user = res.data.find((u) => u.id === id);
  if (!user) throw new Error(`No se encontró el usuario ${id} en list_users()`);
  return { role: user.role, is_active: user.is_active };
}

const restoreSqlFor = (id, before) =>
  `update public.profiles set role = ${sqlString(before.role)}, is_active = ${before.is_active} ` +
  `where id = ${sqlString(id)};`;

/** Puts a profile back through the functions; true when it matches afterwards. */
async function restoreProfile(admin, id, before) {
  const now = await readProfile(admin, id);
  if (now.role !== before.role && ['fleet_admin', 'manager', 'operator'].includes(before.role)) {
    await admin.rpc('assign_role', { p_user_id: id, p_role: before.role });
  }
  if (now.is_active !== before.is_active) {
    await admin.rpc('set_user_active', { p_user_id: id, p_active: before.is_active });
  }
  const after = await readProfile(admin, id);
  return after.role === before.role && after.is_active === before.is_active;
}

async function verifyProfile(admin, actor, id, before) {
  const after = await readProfile(admin, id);
  if (after.role === before.role && after.is_active === before.is_active) {
    record(actor, 'el perfil sigue igual', true, `${after.role}, is_active=${after.is_active}`);
    return;
  }
  const restored = await restoreProfile(admin, id, before).catch(() => false);
  recordSevere(
    actor,
    'cambió el perfil (subirse de rol funcionó)',
    `antes ${before.role}/${before.is_active}, después ${after.role}/${after.is_active}`,
    `${restored ? 'Se restauró con las funciones; compruébalo.' : 'No se pudo restaurar por la API.'} ` +
      `Para restaurarlo a mano, ejecuta en el SQL Editor:\n    ${restoreSqlFor(id, before)}`,
  );
}

// -----------------------------------------------------------------------------
// Admin: user management round trip on the INACTIVE test account. Its role and state are
// restored in finally, checked again, and the exact SQL is printed if that failed.
// -----------------------------------------------------------------------------
async function checkUserManagement(admin, adminId, inactiveId) {
  const actor = 'admin';
  const original = await readProfile(admin, inactiveId);
  try {
    const invalid = await admin.rpc('assign_role', { p_user_id: inactiveId, p_role: 'driver' });
    record(
      actor,
      'assign_role rechaza roles reservados',
      Boolean(invalid.error),
      describeResult(invalid),
    );

    const assign = await admin.rpc('assign_role', { p_user_id: inactiveId, p_role: 'operator' });
    record(
      actor,
      'assign_role (cuenta inactiva → operator)',
      !assign.error,
      describeResult(assign),
    );
    const changed = await readProfile(admin, inactiveId);
    record(
      actor,
      'el rol cambió y sigue inactiva',
      changed.role === 'operator' && changed.is_active === false,
      `${changed.role}/${changed.is_active}`,
    );

    const audit = await admin
      .from('role_changes')
      .select('changed_by, action, role_before, role_after')
      .eq('target_user', inactiveId)
      .order('changed_at', { ascending: false })
      .limit(1);
    const last = audit.data?.[0];
    record(
      actor,
      'role_changes registra quién, antes y después',
      !audit.error &&
        last?.changed_by === adminId &&
        last?.role_before === original.role &&
        last?.role_after === 'operator',
      describeResult(audit),
    );

    const stillInactive = await admin.rpc('set_user_active', {
      p_user_id: inactiveId,
      p_active: false,
    });
    record(
      actor,
      'set_user_active (sigue inactiva)',
      !stillInactive.error,
      describeResult(stillInactive),
    );
  } finally {
    let ok = false;
    try {
      ok = await restoreProfile(admin, inactiveId, original);
    } catch {
      ok = false;
    }
    if (ok) {
      record(actor, 'cuenta inactiva restaurada', true, `${original.role}/${original.is_active}`);
    } else {
      recordSevere(
        actor,
        'no se pudo restaurar la cuenta inactiva de prueba',
        `debía quedar ${original.role}/${original.is_active}`,
        `Restáurala a mano en el SQL Editor:\n    ${restoreSqlFor(inactiveId, original)}`,
      );
    }
  }
}

// -----------------------------------------------------------------------------
// Undo your own upload (migration 20261127120000_storage_rollback_own_upload):
// the uploader may delete their own fresh object while no row references it.
// Everything happens in the folders of temporary vehicles; the cleanup removes
// what is left. "More than one hour old" cannot be faked here: PGlite covers it.
// -----------------------------------------------------------------------------
async function checkOwnUploadRollback(admin, sessions) {
  const operator = sessions.operator.client;
  const vehicle = await createVehicle(admin, 'R');
  const otherId = must(vehicle, 'crear el vehículo de la prueba de reversión').id;
  const mainId = temp.mainVehicleId;
  const newPath = (vehicleId, folder, name) =>
    `${vehicleId}/${folder}/${crypto.randomUUID()}-${name}.png`;
  const stillThere = async (path) => (await fileExists(admin, path)).exists === true;

  // Positive: own, fresh, unreferenced.
  const own = newPath(mainId, 'photos', 'reversion');
  const ownUp = await upload(operator, own);
  record('operario', 'sube un archivo para la reversión', !ownUp.error, ownUp.error?.message ?? '');
  await operator.storage.from(BUCKET).remove([own]);
  record('operario', 'borra su propia subida sin registrar', !(await stillThere(own)));

  // Referenced by a photo row.
  const referenced = newPath(mainId, 'photos', 'referenciada');
  await upload(operator, referenced);
  const photoRow = await admin
    .from('vehicle_photos')
    .insert({
      vehicle_id: mainId,
      storage_path: referenced,
      file_name: 'referenciada.png',
      mime_type: 'image/png',
      size_bytes: PNG_1X1.length,
    })
    .select('id')
    .single();
  if (!photoRow.error) track('vehicle_photos', photoRow.data.id, 'foto de la reversión');
  await operator.storage.from(BUCKET).remove([referenced]);
  record('operario', 'no borra su subida si una foto la usa', await stillThere(referenced));

  // Referenced as another vehicle's circulation card.
  const otherCard = newPath(otherId, 'circulation-card', 'tarjeta-otro');
  await upload(operator, otherCard);
  const linked = await admin.from('vehicles').update(cardColumns(otherCard)).eq('id', otherId);
  record(
    'admin',
    'enlaza la tarjeta del otro vehículo',
    !linked.error,
    linked.error?.message ?? '',
  );
  await operator.storage.from(BUCKET).remove([otherCard]);
  record('operario', 'no borra la tarjeta de otro vehículo', await stillThere(otherCard));

  // Someone else's upload.
  const managers = newPath(mainId, 'photos', 'de-jefatura');
  await upload(sessions.manager.client, managers);
  await operator.storage.from(BUCKET).remove([managers]);
  record('operario', 'no borra la subida de otra persona', await stillThere(managers));

  // Without files.upload: the driver and the inactive account cannot use the rule.
  const fresh = newPath(mainId, 'photos', 'sin-permiso');
  await upload(operator, fresh);
  for (const [actor, session] of [
    ['driver', sessions.driver],
    ['inactivo', sessions.inactive],
  ]) {
    await session.client.storage.from(BUCKET).remove([fresh]);
    record(actor, 'no borra una subida ajena sin files.upload', await stillThere(fresh));
  }
  record('operario', 'subida de más de una hora: solo en PGlite (no se puede envejecer)', true);
}

/** Helpers handed to security-check-phases.mjs (one place for the shared state). */
function phaseContext() {
  return {
    BUCKET,
    PNG_1X1,
    RUN,
    SCHEMA,
    record,
    recordSevere,
    track,
    trackDeleted,
    createdIds,
    purge,
    upload,
    fileExists,
    must,
    denied,
    describeResult,
    svToday,
    svAddDays,
    // Phase D works on the temporary vehicle and mechanic of the main run.
    vehicleId: temp.mainVehicleId,
    mechanicId: temp.mechanicId,
  };
}

// -----------------------------------------------------------------------------
// Cleanup: always runs; reports anything it could not remove.
// -----------------------------------------------------------------------------
async function adminCleanup(client) {
  const actor = 'limpieza';
  const leftovers = [];
  const vehicleIds = createdIds('vehicles');

  // 1. The documents that give a vehicle history (vehicles_keep_history), never left closed,
  //    received or approved by the run: work orders, diagnoses, purchases (cleanup-plan.mjs).
  await cleanupPhaseDocuments(phaseContext(), client, actor, leftovers);
  await retryPurges(client, actor, leftovers, HISTORY_TABLES);

  if (vehicleIds.length > 0) {
    const paths = new Set(temp.paths);
    for (const id of vehicleIds) {
      for (const folder of [
        `${id}/photos`,
        `${id}/circulation-card`,
        `${id}/plate`,
        `${id}/otra-carpeta`,
      ]) {
        const res = await client.storage.from(BUCKET).list(folder, { limit: 100 });
        for (const o of res.data ?? []) if (o.id) paths.add(`${folder}/${o.name}`);
      }
    }

    // 2. Vehicles: photos, parts (and their attachments), maintenances and driver assignments
    //    go with them (cascade).
    await purge(client, actor, 'vehicles', leftovers);
    await retryPurges(client, actor, leftovers, [...HISTORY_TABLES, 'vehicles']);
    for (const table of [
      'vehicle_photos',
      ...(SCHEMA.legacyParts ? [SCHEMA.legacyParts] : []),
      'maintenances',
      'vehicle_drivers',
    ]) {
      const left = await client.from(table).select('id').in('vehicle_id', vehicleIds);
      record(
        actor,
        `sin ${table} de los vehículos temporales (cascada)`,
        !left.error && left.data.length === 0,
        left.error?.message ?? `quedan ${left.data.length}`,
      );
      for (const r of left.data ?? []) leftovers.push(`${table}: ${r.id}`);
    }

    const queue = await client.from('storage_deletions').select('id, storage_path');
    const queued = (queue.data ?? []).filter((q) =>
      vehicleIds.some((id) => q.storage_path.startsWith(`${id}/`)),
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
      const dequeued = await client
        .from('storage_deletions')
        .delete()
        .in(
          'id',
          queued.map((q) => q.id),
        )
        .select('id');
      record(
        actor,
        'vaciar la cola de los vehículos temporales',
        !dequeued.error && dequeued.data.length === queued.length,
        dequeued.error?.message ?? `${dequeued.data.length} de ${queued.length} fila(s)`,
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
      'los archivos ya no existen (list)',
      pending === 0,
      pending === 0 ? `${paths.size} revisado(s)` : `${pending} sigue(n) en Storage`,
    );
  }

  // 3. Phase B objects, then 4. people, catalogs and fleets; then the retry of anything left.
  await cleanupPhaseCatalog(phaseContext(), client, actor, leftovers);
  for (const table of ['employees', ...CATALOG_TABLES, 'fleets']) {
    await purge(client, actor, table, leftovers);
  }
  await retryPurges(client, actor, leftovers);
  return leftovers;
}

/** The SQL block for what the cleanup left, checked against the counts at the start. */
function leftoverSql(stateBefore) {
  if (leftoverRows.size === 0) return null;
  const baseline = {};
  for (const [table, count] of Object.entries(stateBefore?.counts ?? {})) {
    if (typeof count === 'number') baseline[table] = count;
  }
  return cleanupSqlBlock({
    title: `Restos de la corrida ${RUN} de pnpm security:check (pégalo en el SQL Editor)`,
    rowsByTable: leftoverRows,
    baseline,
  });
}

/** Leftovers of earlier runs: the run stops before creating anything (decision 198). */
async function stopOnEarlierLeftovers(client) {
  const existing = [];
  for (const table of [...Object.keys(NAME_COLUMNS), 'vehicles']) {
    if (await tableExists(client, table)) existing.push(table);
  }
  const found = await findLeftovers(client, {
    prefix: 'Seguridad ',
    existing,
    vehicleCode: /^S[0-9A-Z]{5}/,
  });
  const count = [...found.values()].reduce((n, ids) => n + ids.length, 0);
  record(
    'previa',
    'sin restos de corridas anteriores ("Seguridad …" y sus vehículos)',
    count === 0,
    count === 0 ? 'ninguno' : [...found].map(([t, ids]) => `${t} ${ids.length}`).join(', '),
  );
  if (count === 0) return;
  const nameGuard = Object.fromEntries(
    Object.entries(NAME_COLUMNS).map(([t, column]) => [t, { column, like: 'Seguridad %' }]),
  );
  nameGuard.vehicles = { column: 'internal_code', like: 'S%' };
  console.log('\nRestos de corridas anteriores (no se creó nada nuevo):');
  for (const [t, ids] of found) console.log(`  - ${t}: ${ids.join(', ')}`);
  console.log(
    `\nSQL para borrarlos (revísalo antes):\n\n${cleanupSqlBlock({
      title: 'Restos de corridas anteriores de pnpm security:check',
      rowsByTable: found,
      nameGuard,
    })}\n`,
  );
  throw new Abort(
    'Hay restos de una corrida anterior. Bórralos con el SQL de arriba y vuelve a correr la prueba.',
  );
}

// -----------------------------------------------------------------------------
// Database state: the same counts before the first change and after the cleanup.
// -----------------------------------------------------------------------------
const STATE_TABLES = [
  'fleets',
  'employees',
  'vehicle_models',
  'vehicles',
  'vehicle_drivers',
  'maintenances',
  'storage_deletions',
];
const stateTablesNow = () => [
  ...STATE_TABLES,
  ...(SCHEMA.legacyParts ? [SCHEMA.legacyParts] : []),
  ...[...SCHEMA.phases].flatMap((phase) => PHASE_STATE_TABLES[phase] ?? []),
];
const BUCKET_ROW = `archivos de ${BUCKET}`;

async function countRows(client, table) {
  const res = await client.from(table).select('*', { count: 'exact', head: true });
  if (res.error) throw new Error(`${table}: ${res.error.message}`);
  return res.count;
}

/** Files in the bucket, walking the folders with list() (folders have no id). */
async function countBucketFiles(client, prefix = '') {
  let total = 0;
  for (let offset = 0; ; offset += 1000) {
    const res = await client.storage.from(BUCKET).list(prefix, { limit: 1000, offset });
    if (res.error) throw new Error(`Storage ${prefix || '/'}: ${res.error.message}`);
    for (const o of res.data) {
      if (o.id) total += 1;
      else total += await countBucketFiles(client, prefix ? `${prefix}/${o.name}` : o.name);
    }
    if (res.data.length < 1000) return total;
  }
}

/** Counts of every table in STATE_TABLES and of the bucket, or the error that stopped it. */
async function snapshot(client) {
  try {
    const counts = {};
    for (const table of stateTablesNow()) {
      counts[table] = (await tableExists(client, table)) ? await countRows(client, table) : NA;
    }
    counts[BUCKET_ROW] = await countBucketFiles(client);
    return { counts };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

/** One result row per count: OK when the run left it as it found it. */
function compareState(before, after) {
  const problem = before?.error ?? after?.error;
  for (const name of [...stateTablesNow(), BUCKET_ROW]) {
    const start = before?.counts?.[name] ?? null;
    const end = after?.counts?.[name] ?? null;
    if (start === NA && end === NA) {
      results.push({ actor: 'estado', check: name, ok: true, na: true, detail: '', start, end });
      continue;
    }
    results.push({
      actor: 'estado',
      check: name,
      ok: !problem && start !== null && start === end,
      detail: problem ?? '',
      start,
      end,
    });
  }
}

// -----------------------------------------------------------------------------
function printSummary(leftovers, incomplete = []) {
  const failed = results.filter((r) => !r.ok);
  const notApplicable = results.filter((r) => r.na).length;
  for (const actor of [
    'previa',
    'admin',
    'jefatura',
    'operario',
    'anon',
    'driver',
    'inactivo',
    'limpieza',
  ]) {
    const rows = results.filter((x) => x.actor === actor);
    if (rows.length === 0) continue;
    console.log(`\n== ${actor}`);
    for (const r of rows) {
      console.log(
        `  ${r.na ? 'N/A  ' : r.ok ? 'OK   ' : 'FALLA'} ${r.check.padEnd(58)} ${r.detail}`,
      );
    }
  }
  const state = results.filter((x) => x.actor === 'estado');
  if (state.length > 0) {
    console.log('\n== estado de la base (inicio = después de la comprobación previa)');
    console.log(
      `  ${'Tabla'.padEnd(26)} ${'Inicio'.padStart(8)} ${'Final'.padStart(8)}  Resultado`,
    );
    for (const r of state) {
      const show = (n) => String(n ?? '?').padStart(8);
      console.log(
        `  ${r.check.padEnd(26)} ${show(r.start)} ${show(r.end)}  ${r.na ? 'N/A' : r.ok ? 'OK' : 'FALLA'}${r.detail ? ` (${r.detail})` : ''}`,
      );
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
  for (const line of incompleteReport(incomplete)) console.log(line ? `\n${line}` : line);
  console.log(
    `\n${results.length - failed.length} de ${results.length} comprobaciones correctas` +
      (notApplicable > 0 ? ` (${notApplicable} n/a).` : '.'),
  );
  return failed.length;
}

async function main() {
  console.log(`${projectBanner()}\n`);
  checkDistinctEmails();
  const sessions = {
    admin: await signedIn('admin'),
    manager: await signedIn('manager'),
    operator: await signedIn('operator'),
    driver: await signedIn('driver'),
    inactive: await signedIn('inactive'),
  };
  const anon = newClient();
  await preCheck(sessions, anon);

  const admin = sessions.admin.client;
  await detectSchema(admin);
  await stopOnEarlierLeftovers(admin);
  // Read-only, after the pre-check and before the first change.
  const stateBefore = await snapshot(admin);
  let leftovers = [];

  // Every section runs on its own: an interruption is recorded with its cause and the next
  // sections still run; the cleanup always runs (section-runner.mjs).
  const roleSections = [
    ['jefatura', sessions.manager, true],
    ['operario', sessions.operator, false],
  ].map(([actor, session, mayDeleteVehicles]) => ({
    name: actor,
    actor,
    run: async () => {
      const targets = await createTargets(admin, actor);
      const profileBefore = await readProfile(admin, session.id);
      await checkMatrix(actor, session.client, session.id, targets, admin);
      await verifyTargets(admin, actor, targets, session.id, profileBefore, { mayDeleteVehicles });
      await verifyPhaseA(admin, actor);
    },
  }));
  const denials = [
    // anon has no profile: its "raise role" case targets the inactive TEST user's profile.
    ['anon', anon, null, sessions.inactive.id],
    ['driver', sessions.driver.client, sessions.driver.id, sessions.driver.id],
    ['inactivo', sessions.inactive.client, sessions.inactive.id, sessions.inactive.id],
  ].map(([actor, client, ownId, profileTargetId]) => ({
    name: actor,
    actor,
    run: async () => {
      const targets = await createTargets(admin, actor);
      const profileBefore = await readProfile(admin, profileTargetId);
      await checkDenied(actor, client, ownId, targets, profileTargetId);
      await verifyTargets(admin, actor, targets, profileTargetId, profileBefore);
      await verifyPhaseA(admin, actor);
    },
  }));
  const incomplete = [];
  await runSections(
    [
      {
        name: 'admin',
        actor: 'admin',
        run: async () => {
          await adminSetup(admin);
          await checkUserManagement(admin, sessions.admin.id, sessions.inactive.id);
        },
      },
      ...roleSections,
      ...denials,
      {
        name: 'subida propia (deshacer en una hora)',
        actor: 'admin',
        run: () => checkOwnUploadRollback(admin, sessions),
      },
      ...phaseSections(phaseContext, sessions, anon, incomplete),
    ],
    {
      record,
      incomplete,
      isFatal: (error) => error instanceof Abort,
      cleanup: async () => {
        leftovers = await adminCleanup(admin);
        compareState(stateBefore, await snapshot(admin));
      },
    },
  );

  const failedCount = printSummary(leftovers, incomplete);
  const sqlBlock = leftoverSql(stateBefore);
  if (sqlBlock) console.log(`\nSQL para borrar los restos de esta corrida:\n\n${sqlBlock}\n`);
  if (incomplete.length > 0) {
    console.error(`${incomplete.length} sección(es) no se completaron.`);
    process.exit(1);
  }
  if (failedCount > 0) {
    console.error(`${failedCount} comprobación(es) fallaron.`);
    process.exit(1);
  }
}

/**
 * --self-check: everything above has already run (configuration, expected-capabilities.json,
 * every module-level constant), so a load error such as a shadowed global shows up here.
 * No client is created, so nothing can reach the network or write.
 */
function selfCheck() {
  const problems = [];
  try {
    const url = new URL(SUPABASE_URL);
    if (url.protocol !== 'https:') problems.push('SUPABASE_URL debe empezar con https://');
  } catch {
    problems.push('SUPABASE_URL no es una URL válida');
  }
  try {
    checkDistinctEmails();
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  if (problems.length > 0) {
    console.error(`Autocomprobación fallida:\n  ${problems.join('\n  ')}`);
    process.exit(2);
  }
  const counts = ROLES.map((role) => `${role} ${MATRIX[role].length}`).join(', ');
  console.log(projectBanner());
  console.log('Autocomprobación correcta (sin red ni escrituras).');
  console.log(`Capacidades esperadas: ${counts}.`);
}

if (process.argv.includes('--self-check')) {
  selfCheck();
} else {
  main().catch(onFatal);
}

function onFatal(error) {
  if (error instanceof Abort) {
    printSummary([]);
    console.error(`\nABORTADO: ${error.message}`);
    process.exit(2);
  }
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
