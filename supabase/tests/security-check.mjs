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
// The admin part creates a temporary fleet / vehicle / part / maintenance / file and
// deletes them at the end (including the Storage objects). It never touches the seed
// data: delete_demo_vehicles() is only checked to be DENIED for the other roles.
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

const results = [];
const record = (actor, check, ok, detail = '') => {
  results.push({ actor, check, ok, detail });
};

function newClient() {
  return createClient(URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function signedIn(name) {
  const client = newClient();
  const { error } = await client.auth.signInWithPassword(USERS[name]);
  if (error) throw new Error(`No se pudo iniciar sesión como ${name}: ${error.message}`);
  return client;
}

/** Denied = an error, or nothing read / changed. */
const denied = ({ data, error }) =>
  Boolean(error) || data === null || (Array.isArray(data) && data.length === 0);
const describeResult = ({ data, error }) =>
  error
    ? `${error.code ?? ''} ${error.message}`.trim()
    : `${Array.isArray(data) ? data.length : 1} fila(s)`;

// -----------------------------------------------------------------------------
// Admin: set up temporary data and check full access.
// -----------------------------------------------------------------------------
async function adminSetup(client) {
  const actor = 'admin';
  for (const name of [...TABLES, ...VIEWS]) {
    const res = await client.from(name).select('*').limit(1);
    record(actor, `leer ${name}`, !res.error, describeResult(res));
  }

  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  const fleet = await client
    .from('fleets')
    .insert({ name: `Seguridad ${suffix}`, owner_name: 'Prueba de seguridad' })
    .select()
    .single();
  record(actor, 'crear flota', !fleet.error, describeResult(fleet));
  if (fleet.error) throw new Error('El administrador no pudo crear la flota de prueba.');

  const vehicle = await client
    .from('vehicles')
    .insert({
      fleet_id: fleet.data.id,
      internal_code: `SEC-${suffix}`,
      plate: `S-${suffix}`,
      brand: 'Prueba',
      model: 'Seguridad',
      year: 2024,
      type: 'truck',
      fuel_type: 'diesel',
    })
    .select()
    .single();
  record(actor, 'crear vehículo', !vehicle.error, describeResult(vehicle));
  if (vehicle.error) throw new Error('El administrador no pudo crear el vehículo de prueba.');
  const vehicleId = vehicle.data.id;

  const updated = await client
    .from('fleets')
    .update({ owner_name: 'Prueba de seguridad (editada)' })
    .eq('id', fleet.data.id)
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

  const download = await client.storage.from(BUCKET).download(photoPath);
  record(actor, 'descargar archivo', !download.error, download.error?.message ?? 'ok');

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

  const demoCount = await client.rpc('demo_vehicle_count');
  record(
    actor,
    'rpc demo_vehicle_count',
    !demoCount.error,
    demoCount.error?.message ?? `${demoCount.data}`,
  );

  return { fleetId: fleet.data.id, vehicleId, photoPath, partId: part.data?.id };
}

async function adminCleanup(client, temp) {
  const actor = 'admin';
  const removed = await client.from('vehicles').delete().eq('id', temp.vehicleId).select();
  record(
    actor,
    'borrar vehículo (cascada)',
    !removed.error && removed.data.length === 1,
    describeResult(removed),
  );

  const queue = await client.from('storage_deletions').select('id, storage_path');
  const queued = (queue.data ?? []).filter((q) => q.storage_path.startsWith(`${temp.vehicleId}/`));
  record(
    actor,
    'la cola storage_deletions recibe la foto',
    queued.some((q) => q.storage_path === temp.photoPath),
    `${queued.length} ruta(s)`,
  );
  if (queued.length > 0) {
    const storageRemove = await client.storage
      .from(BUCKET)
      .remove(queued.map((q) => q.storage_path));
    record(
      actor,
      'borrar archivos de Storage',
      !storageRemove.error,
      storageRemove.error?.message ?? 'ok',
    );
    await client
      .from('storage_deletions')
      .delete()
      .in(
        'id',
        queued.map((q) => q.id),
      );
  }
  const gone = await client.storage.from(BUCKET).download(temp.photoPath);
  record(
    actor,
    'el archivo ya no existe',
    Boolean(gone.error),
    gone.error?.message ?? 'sigue existiendo',
  );

  const fleet = await client.from('fleets').delete().eq('id', temp.fleetId).select();
  record(
    actor,
    'borrar flota vacía',
    !fleet.error && fleet.data.length === 1,
    describeResult(fleet),
  );
}

// -----------------------------------------------------------------------------
// Everyone else: denied everywhere.
// -----------------------------------------------------------------------------
async function checkDenied(actor, client, temp, ownUserId) {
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

  const insert = await client.from('fleets').insert({ name: 'No', owner_name: 'No' }).select();
  record(actor, 'crear flota', denied(insert), describeResult(insert));
  const update = await client.from('fleets').update({ name: 'No' }).neq('id', ZERO_UUID).select();
  record(actor, 'editar flotas', denied(update), describeResult(update));
  const del = await client.from('vehicles').delete().eq('id', temp.vehicleId).select();
  record(actor, 'borrar vehículo', denied(del), describeResult(del));
  const profile = await client
    .from('profiles')
    .update({ role: 'fleet_admin', is_active: true })
    .neq('id', ZERO_UUID)
    .select();
  record(actor, 'subirse de rol', denied(profile), describeResult(profile));

  const rpcs = [
    ['complete_maintenance', { p_maintenance_id: ZERO_UUID, p_completed_on: '2026-01-01' }],
    ['set_primary_vehicle_photo', { p_photo_id: ZERO_UUID }],
    ['remove_vehicle_photo', { p_photo_id: ZERO_UUID }],
    ['delete_demo_vehicles', {}],
    ['demo_vehicle_count', {}],
    ['is_valid_vehicle_file_path', { object_name: `${temp.vehicleId}/photos/x.png` }],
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
    .upload(`${temp.vehicleId}/photos/${crypto.randomUUID()}.png`, PNG_1X1, {
      contentType: 'image/png',
    });
  record(actor, 'subir archivo', Boolean(upload.error), upload.error?.message ?? 'se subió');
  const list = await client.storage.from(BUCKET).list(temp.vehicleId);
  record(actor, 'listar bucket', denied(list), describeResult(list));
  const download = await client.storage.from(BUCKET).download(temp.photoPath);
  record(
    actor,
    'descargar archivo',
    Boolean(download.error),
    download.error?.message ?? 'se descargó',
  );
  const remove = await client.storage.from(BUCKET).remove([temp.photoPath]);
  record(actor, 'borrar archivo', denied(remove), describeResult(remove));
}

// -----------------------------------------------------------------------------
async function main() {
  console.log(`Proyecto: ${URL}\n`);
  const admin = await signedIn('admin');
  const driver = await signedIn('driver');
  const inactive = await signedIn('inactive');
  const anon = newClient();

  const temp = await adminSetup(admin);
  try {
    const driverId = (await driver.auth.getUser()).data.user?.id;
    const inactiveId = (await inactive.auth.getUser()).data.user?.id;
    await checkDenied('anon', anon, temp, null);
    await checkDenied('driver', driver, temp, driverId);
    await checkDenied('inactivo', inactive, temp, inactiveId);
  } finally {
    await adminCleanup(admin, temp);
  }

  const failed = results.filter((r) => !r.ok);
  for (const actor of ['admin', 'anon', 'driver', 'inactivo']) {
    console.log(`\n== ${actor}`);
    for (const r of results.filter((x) => x.actor === actor)) {
      console.log(`  ${r.ok ? 'OK   ' : 'FALLA'} ${r.check.padEnd(40)} ${r.detail}`);
    }
  }
  console.log(`\n${results.length - failed.length} de ${results.length} comprobaciones correctas.`);
  if (failed.length > 0) {
    console.error(`${failed.length} comprobación(es) fallaron.`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
