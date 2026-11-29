// Repository contract against the DEVELOPMENT Supabase project (TSGDEV). No Docker. Never in the CI.
//
// Runs the same cases as src/data/contract (which pass against the demo layer in the CI) through
// the web app's Supabase adapters, signed in as the Admin, Jefatura and Operario test accounts.
//
//   pnpm test:supabase                 the run
//   pnpm test:supabase --self-check    offline: validates the configuration, the expected
//                                      capabilities and the files it needs; no network, no writes
//
// Credentials: supabase/tests/.env.security (git-ignored), the same five accounts as
// pnpm security:check. Same care as security-check.mjs:
//   * Pre-check before any write: five different accounts, each with its expected role, state and
//     my_capabilities(). Otherwise exit 2 without changes.
//   * Every case works on temporary objects named "Contrato <RUN> ...", created in this run and
//     written to a ledger (supabase/tests/.contract-ledger.json, git-ignored) as soon as they
//     exist. Never sample data: the cleanup deletes only ledger ids whose name carries the suffix.
//   * Counts of the tables and of the bucket before and after, printed as a state table.
//   * Cleanup always runs and must delete exactly what the cases left: anything missing or left
//     over is a FALLA with its id.
//   * If a previous run was interrupted, its ledger is still there: the next run prints the SQL to
//     delete those rows, cleans them first and only then starts.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { CLEANUP_ORDER, cleanupSqlBlock, findLeftovers } from './cleanup-plan.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const WEB = resolve(ROOT, 'apps/web');
const LEDGER_FILE = resolve(HERE, '.contract-ledger.json');
const LEDGER_PREFIX = 'CONTRACT_LEDGER ';
const BUCKET = 'vehicle-files';
const SELF_CHECK = process.argv.includes('--self-check');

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
const ACCOUNTS = {
  admin: { email: env('TEST_ADMIN_EMAIL'), password: env('TEST_ADMIN_PASSWORD') },
  manager: { email: env('TEST_MANAGER_EMAIL'), password: env('TEST_MANAGER_PASSWORD') },
  operator: { email: env('TEST_OPERATOR_EMAIL'), password: env('TEST_OPERATOR_PASSWORD') },
  driver: { email: env('TEST_DRIVER_EMAIL'), password: env('TEST_DRIVER_PASSWORD') },
  inactive: { email: env('TEST_INACTIVE_EMAIL'), password: env('TEST_INACTIVE_PASSWORD') },
};

const MATRIX = JSON.parse(readFileSync(resolve(HERE, 'expected-capabilities.json'), 'utf8'));
const EXPECTED = {
  admin: { role: 'fleet_admin', is_active: true, capabilities: MATRIX.fleet_admin },
  manager: { role: 'manager', is_active: true, capabilities: MATRIX.manager },
  operator: { role: 'operator', is_active: true, capabilities: MATRIX.operator },
  driver: { role: 'driver', is_active: true, capabilities: MATRIX.driver },
  inactive: { role: 'fleet_admin', is_active: false, capabilities: [] },
};

const RUN = Math.random().toString(36).slice(2, 7).toUpperCase();

/** What the name of each temporary row must contain for the cleanup to touch it. */
const NAME_COLUMN = {
  fleets: 'name',
  vehicles: 'internal_code',
  vehicle_models: 'brand',
  part_categories: 'name',
  units_of_measure: 'name',
  maintenance_types: 'name',
  employees: 'full_name',
  maintenances: 'title',
  // Phase B.
  parts: 'name',
  suppliers: 'name',
  salespeople: 'full_name',
  // Phase C: the notes carry the run label.
  purchase_orders: 'notes',
  // Phase D.
  diagnoses: 'findings',
  work_orders: 'description',
};
/**
 * Order of deletion (cleanup-plan.mjs, decision 198): the documents that give a vehicle history
 * (work orders, diagnoses, purchases) before the vehicles, which take their maintenances, photos
 * and assignments with them; then phase B, people, catalogs and fleets. The contract never
 * approves, closes or receives in TSGDEV; open documents are cancelled first.
 */
const PURGE_ORDER = CLEANUP_ORDER;
const STATE_TABLES = [
  'fleets',
  'employees',
  'vehicle_models',
  'part_categories',
  'units_of_measure',
  'maintenance_types',
  'vehicles',
  'vehicle_drivers',
  'vehicle_photos',
  'maintenances',
  'storage_deletions',
  // Phase B (counted only once its migration is applied).
  'parts',
  'part_files',
  'part_compatibility',
  'suppliers',
  'supplier_branches',
  'salespeople',
  'salesperson_assignments',
  'supplier_parts',
  // Phase C.
  'purchase_orders',
  'purchase_order_items',
  'purchase_order_files',
  'inventory_movements',
  // Phase D.
  'diagnoses',
  'diagnosis_items',
  'work_orders',
  'work_order_items',
  // Phase E (audit_log is not counted: it grows with every run by design).
  'maintenance_type_parts',
];
const BUCKET_ROW = `archivos de ${BUCKET}`;

const results = [];
const record = (section, check, ok, detail = '') => results.push({ section, check, ok, detail });

class Abort extends Error {}

function newClient() {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const sqlString = (value) => `'${String(value).replaceAll("'", "''")}'`;

// -----------------------------------------------------------------------------
// Ledger: created and deleted ids, by table, written as the cases report them.
// -----------------------------------------------------------------------------
function emptyLedger(run) {
  return { run, entries: [] };
}

function readLedger() {
  if (!existsSync(LEDGER_FILE)) return null;
  try {
    return JSON.parse(readFileSync(LEDGER_FILE, 'utf8'));
  } catch {
    return { run: '?', entries: [] };
  }
}

function writeLedger(ledger) {
  writeFileSync(LEDGER_FILE, JSON.stringify(ledger, null, 2));
}

/** created − deleted, by table. */
function pendingByTable(ledger) {
  const created = new Map();
  const deleted = new Map();
  for (const e of ledger.entries) {
    const target = e.op === 'create' ? created : deleted;
    if (!target.has(e.table)) target.set(e.table, new Map());
    target.get(e.table).set(e.id, e.label ?? '');
  }
  const pending = new Map();
  for (const [table, ids] of created) {
    const gone = deleted.get(table) ?? new Map();
    pending.set(
      table,
      [...ids].filter(([id]) => !gone.has(id)).map(([id, label]) => ({ id, label })),
    );
  }
  return { created, deleted, pending };
}

/** The SQL a person can run in the SQL Editor to remove what an interrupted run left. */
function cleanupSql(ledger) {
  const { pending } = pendingByTable(ledger);
  const rowsByTable = new Map([...pending].map(([table, rows]) => [table, rows.map((r) => r.id)]));
  const nameGuard = Object.fromEntries(
    Object.entries(NAME_COLUMN).map(([table, column]) => [
      table,
      { column, like: `%${ledger.run}%` },
    ]),
  );
  return cleanupSqlBlock({
    title: `Restos de la corrida ${ledger.run} de pnpm test:supabase (solo filas con el sufijo)`,
    rowsByTable,
    nameGuard,
  });
}

// -----------------------------------------------------------------------------
// Pre-check: nothing is written until every account is exactly what it should be.
// -----------------------------------------------------------------------------
async function signedIn(name) {
  const client = newClient();
  const { data, error } = await client.auth.signInWithPassword(ACCOUNTS[name]);
  if (error) throw new Abort(`No se pudo iniciar sesión como ${name}: ${error.message}`);
  return { client, id: data.user.id };
}

function checkDistinctEmails() {
  const emails = Object.values(ACCOUNTS).map((a) => a.email.trim().toLowerCase());
  if (new Set(emails).size !== emails.length) {
    throw new Abort('Las cinco cuentas de prueba deben ser distintas.');
  }
}

async function preCheck(sessions) {
  const ids = Object.values(sessions).map((s) => s.id);
  if (new Set(ids).size !== ids.length) throw new Abort('Dos cuentas son el mismo usuario.');
  for (const [name, session] of Object.entries(sessions)) {
    const want = EXPECTED[name];
    const profile = await session.client
      .from('profiles')
      .select('role, is_active')
      .eq('id', session.id)
      .maybeSingle();
    const caps = await session.client.rpc('my_capabilities');
    const got = [...(caps.data ?? [])].sort();
    const expected = [...want.capabilities].sort();
    const ok =
      !profile.error &&
      profile.data?.role === want.role &&
      profile.data?.is_active === want.is_active &&
      JSON.stringify(got) === JSON.stringify(expected);
    record(
      'previa',
      `${name}: rol, estado y capacidades`,
      ok,
      ok ? '' : `${profile.data?.role}/${profile.data?.is_active}, ${got.length} capacidad(es)`,
    );
    if (!ok) throw new Abort(`La cuenta ${name} no es lo esperado; no se escribió nada.`);
  }
}

// -----------------------------------------------------------------------------
// State of the database: counts before and after.
// -----------------------------------------------------------------------------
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

const isMissingTable = (error) =>
  /42P01|PGRST205|does not exist|schema cache/.test(`${error.code ?? ''} ${error.message ?? ''}`);

async function snapshot(client) {
  try {
    const counts = {};
    for (const table of STATE_TABLES) {
      // A GET probe first: a HEAD request on a missing table comes back without an error
      // (empty 404 body), so it cannot tell a missing table from an empty one.
      const probe = await client.from(table).select('*').limit(1);
      // A table of a phase whose migration is not applied yet: not counted.
      if (probe.error && (isMissingTable(probe.error) || probe.status === 404)) {
        counts[table] = 'n/a';
        continue;
      }
      const res = await client.from(table).select('*', { count: 'exact', head: true });
      if (res.status === 404) {
        counts[table] = 'n/a';
        continue;
      }
      if (res.error) throw new Error(`${table}: ${res.error.message}`);
      counts[table] = res.count;
    }
    counts[BUCKET_ROW] = await countBucketFiles(client);
    return { counts };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

// -----------------------------------------------------------------------------
// Cleanup: exactly the ledger rows that are still pending, and only with the suffix.
// -----------------------------------------------------------------------------
/**
 * Deletes the ledger's pending rows. With `previous` (the ledger of an earlier run), a row that
 * is no longer there counts as already cleaned: that run's own cleanup removed it.
 */
async function cleanup(admin, ledger, { previous = false } = {}) {
  const { pending, deleted } = pendingByTable(ledger);
  const leftovers = [];
  const idsOf = (table) => [
    ...(pending.get(table) ?? []).map((r) => r.id),
    ...(deleted.get(table) ?? new Map()).keys(),
  ];
  const folders = idsOf('vehicles');
  /** Storage folders of the temporary rows: vehicles and catalog parts. */
  const storageFolders = [
    ...folders.flatMap((id) => [`${id}/photos`, `${id}/circulation-card`, `${id}/plate`]),
    ...idsOf('parts').map((id) => `parts/${id}`),
    ...idsOf('purchase_orders').map((id) => `purchases/${id}`),
  ];

  // Work orders are deleted only open or cancelled: cancel the in-progress ones first.
  const workOrderIds = (pending.get('work_orders') ?? []).map((r) => r.id);
  if (workOrderIds.length > 0) {
    await admin
      .from('work_orders')
      .update({ status: 'cancelled' })
      .in('id', workOrderIds)
      .eq('status', 'in_progress');
  }
  // Orders can be deleted only as drafts or cancelled: cancel the temporary ones first.
  const orderIds = (pending.get('purchase_orders') ?? []).map((r) => r.id);
  if (orderIds.length > 0) {
    await admin
      .from('purchase_orders')
      .update({ status: 'cancelled', notes: `Contrato ${ledger.run} limpieza` })
      .in('id', orderIds)
      .in('status', ['draft', 'sent']);
  }

  // Two passes: what the first one could not delete (a dependency removed later in the same
  // pass) is tried once more; only the last attempt is recorded.
  const retry = new Set();
  const removedSoFar = new Map();
  const purgeTable = async (table, final) => {
    const rows = (pending.get(table) ?? []).filter((r) => !removedSoFar.get(table)?.has(r.id));
    const casesDeleted = [...(deleted.get(table) ?? new Map()).keys()];
    if (rows.length === 0 && casesDeleted.length === 0) return;
    const column = NAME_COLUMN[table];
    const ids = rows.map((r) => r.id);
    const before = await admin
      .from(table)
      .select(`id, ${column}`)
      .in('id', [...ids, ...casesDeleted]);
    const present = new Map((before.data ?? []).map((r) => [r.id, r[column]]));
    const revived = casesDeleted.filter((id) => present.has(id));
    const absent = ids.filter((id) => !present.has(id));
    const missing = previous ? [] : absent;
    const expectedCount = previous ? ids.length - absent.length : ids.length;
    const foreign = ids.filter(
      (id) => present.has(id) && !String(present.get(id)).includes(ledger.run),
    );
    const deletable = ids.filter((id) => present.has(id) && !foreign.includes(id));
    const removed =
      deletable.length > 0
        ? await admin.from(table).delete().in('id', deletable).select('id')
        : { data: [], error: null };
    const count = removed.data?.length ?? 0;
    const gone = removedSoFar.get(table) ?? new Set();
    for (const r of removed.data ?? []) gone.add(r.id);
    removedSoFar.set(table, gone);
    if (!final && count < deletable.length) {
      retry.add(table);
      return;
    }
    const ok =
      !before.error &&
      !removed.error &&
      revived.length === 0 &&
      missing.length === 0 &&
      foreign.length === 0 &&
      count === expectedCount;
    record(
      'limpieza',
      `${table}: borrar ${ids.length} fila(s) temporal(es)`,
      ok,
      [
        `${count} de ${ids.length} borrada(s)`,
        missing.length ? `ya no estaban: ${missing.join(', ')}` : '',
        revived.length ? `borradas por un caso pero siguen: ${revived.join(', ')}` : '',
        foreign.length ? `sin el sufijo ${ledger.run} (no se tocaron): ${foreign.join(', ')}` : '',
        before.error?.message ?? removed.error?.message ?? '',
      ]
        .filter(Boolean)
        .join('; '),
    );
    for (const id of [...deletable, ...foreign])
      if (!removed.data?.some((r) => r.id === id)) leftovers.push(`${table}: ${id}`);
  };
  for (const table of PURGE_ORDER) await purgeTable(table, false);
  for (const table of PURGE_ORDER) if (retry.has(table)) await purgeTable(table, true);

  // Cascades of the vehicles.
  if (folders.length > 0) {
    for (const table of ['vehicle_photos', 'maintenances', 'vehicle_drivers']) {
      const left = await admin.from(table).select('id').in('vehicle_id', folders);
      const ok = !left.error && left.data.length === 0;
      record('limpieza', `sin ${table} de los vehículos temporales`, ok, left.error?.message ?? '');
      for (const r of left.data ?? []) leftovers.push(`${table}: ${r.id}`);
    }
  }
  if (storageFolders.length > 0) {
    // Files: the queue rows and every object left in the temporary folders.
    const paths = new Set();
    for (const folder of storageFolders) {
      const res = await admin.storage.from(BUCKET).list(folder, { limit: 1000 });
      for (const o of res.data ?? []) if (o.id) paths.add(`${folder}/${o.name}`);
    }
    const queue = await admin.from('storage_deletions').select('id, storage_path');
    const queued = (queue.data ?? []).filter((q) =>
      storageFolders.some((folder) => q.storage_path.startsWith(`${folder}/`)),
    );
    for (const q of queued) paths.add(q.storage_path);
    if (paths.size > 0) {
      const res = await admin.storage.from(BUCKET).remove([...paths]);
      record('limpieza', 'borrar los archivos temporales', !res.error, `${paths.size} ruta(s)`);
    }
    if (queued.length > 0) {
      const res = await admin
        .from('storage_deletions')
        .delete()
        .in(
          'id',
          queued.map((q) => q.id),
        )
        .select('id');
      const ok = !res.error && res.data.length === queued.length;
      record(
        'limpieza',
        'vaciar la cola de los vehículos temporales',
        ok,
        `${res.data?.length ?? 0} de ${queued.length} fila(s)`,
      );
      if (!ok) for (const q of queued) leftovers.push(`storage_deletions: ${q.storage_path}`);
    }
  }
  return leftovers;
}

// -----------------------------------------------------------------------------
// The run.
// -----------------------------------------------------------------------------
function runVitest(ledger) {
  return new Promise((resolvePromise) => {
    const config = JSON.stringify({
      url: SUPABASE_URL,
      anonKey: ANON_KEY,
      run: RUN,
      accounts: ACCOUNTS,
    });
    const child = spawn(
      'pnpm',
      [
        'exec',
        'vitest',
        'run',
        '--config',
        'vitest.supabase.config.ts',
        '--disable-console-intercept',
      ],
      {
        cwd: WEB,
        env: { ...process.env, CONTRACT_CONFIG: config },
        shell: process.platform === 'win32',
        stdio: ['ignore', 'pipe', 'inherit'],
      },
    );
    let buffer = '';
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline).replace(/\r$/, '');
        buffer = buffer.slice(newline + 1);
        const at = line.indexOf(LEDGER_PREFIX);
        if (at >= 0) {
          ledger.entries.push(JSON.parse(line.slice(at + LEDGER_PREFIX.length)));
          writeLedger(ledger);
        } else {
          console.log(line);
        }
      }
    });
    child.on('close', (code) => resolvePromise(code ?? 1));
  });
}

function printSummary(before, after, leftovers) {
  for (const section of ['previa', 'restos', 'contrato', 'limpieza']) {
    const rows = results.filter((r) => r.section === section);
    if (rows.length === 0) continue;
    console.log(`\n== ${section}`);
    for (const r of rows)
      console.log(`  ${r.ok ? 'OK   ' : 'FALLA'} ${r.check.padEnd(56)} ${r.detail}`);
  }
  if (before && after) {
    console.log('\n== estado de la base (inicio = después de la comprobación previa)');
    console.log(
      `  ${'Tabla'.padEnd(26)} ${'Inicio'.padStart(8)} ${'Final'.padStart(8)}  Resultado`,
    );
    const problem = before.error ?? after.error;
    for (const name of [...STATE_TABLES, BUCKET_ROW]) {
      const start = before.counts?.[name];
      const end = after.counts?.[name];
      const ok = !problem && start !== undefined && start === end;
      results.push({ section: 'estado', check: name, ok });
      console.log(
        `  ${name.padEnd(26)} ${String(start ?? '?').padStart(8)} ${String(end ?? '?').padStart(8)}  ${ok ? 'OK' : 'FALLA'}${problem ? ` (${problem})` : ''}`,
      );
    }
  }
  if (leftovers.length > 0) {
    console.log('\nObjetos temporales que quedaron:');
    for (const l of leftovers) console.log(`  - ${l}`);
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} de ${results.length} comprobaciones correctas.`);
  return failed;
}

async function main() {
  console.log(`Proyecto: ${SUPABASE_URL}\nCorrida: ${RUN}\n`);
  checkDistinctEmails();
  const sessions = {};
  for (const name of Object.keys(ACCOUNTS)) sessions[name] = await signedIn(name);
  await preCheck(sessions);
  const admin = sessions.admin.client;

  // Leftovers of an interrupted run come first.
  const previous = readLedger();
  if (previous && previous.entries.length > 0) {
    console.log(
      `Quedó el registro de la corrida ${previous.run}, que no terminó. SQL para borrar sus restos:\n`,
    );
    console.log(cleanupSql(previous));
    console.log('\nSe limpian ahora con la cuenta Admin antes de empezar.\n');
    const left = await cleanup(admin, previous, { previous: true });
    for (const r of results.filter((x) => x.section === 'limpieza')) r.section = 'restos';
    if (left.length > 0 || results.some((r) => !r.ok)) {
      printSummary(null, null, left);
      throw new Abort(
        'No se pudieron borrar los restos de la corrida anterior. Usa el SQL de arriba.',
      );
    }
  }
  rmSync(LEDGER_FILE, { force: true });

  // Rows of earlier runs the ledger does not know about ("Contrato …"): stop before creating.
  const existing = [];
  for (const table of [...Object.keys(NAME_COLUMN), 'vehicles']) {
    const probe = await admin.from(table).select('id').limit(1);
    if (!probe.error) existing.push(table);
  }
  const strays = await findLeftovers(admin, { prefix: 'Contrato ', existing });
  if (strays.size > 0) {
    const nameGuard = Object.fromEntries(
      Object.entries(NAME_COLUMN).map(([table, column]) => [table, { column, like: 'Contrato %' }]),
    );
    // Stray vehicles are found through their "Contrato …" fleet: their code has no prefix.
    delete nameGuard.vehicles;
    console.log('Restos de corridas anteriores sin registro (no se creó nada nuevo):');
    for (const [table, ids] of strays) console.log(`  - ${table}: ${ids.join(', ')}`);
    console.log(
      `\n${cleanupSqlBlock({ title: 'Restos de pnpm test:supabase', rowsByTable: strays, nameGuard })}\n`,
    );
    throw new Abort('Hay restos de una corrida anterior. Bórralos con el SQL de arriba.');
  }

  const ledger = emptyLedger(RUN);
  writeLedger(ledger);
  const before = await snapshot(admin);
  let leftovers = [];
  let code = 1;
  try {
    code = await runVitest(ledger);
    record('contrato', 'casos del contrato de repositorios (Vitest)', code === 0, `código ${code}`);
  } finally {
    leftovers = await cleanup(admin, ledger);
  }
  const after = await snapshot(admin);
  const failed = printSummary(before, after, leftovers);
  const cleanupOk =
    leftovers.length === 0 && results.every((r) => r.section !== 'limpieza' || r.ok);
  // The ledger only matters while temporary rows may remain: a clean cleanup removes it even
  // when a contract case failed.
  if (cleanupOk) rmSync(LEDGER_FILE, { force: true });
  if (failed > 0 && !cleanupOk) {
    if (leftovers.length > 0) {
      console.log(`\nSQL para borrar los restos (SQL Editor):\n\n${cleanupSql(ledger)}\n`);
    }
    console.log(
      `\nEl registro queda en ${LEDGER_FILE}; la próxima corrida imprime el SQL y lo limpia.`,
    );
  }
  process.exit(failed === 0 ? 0 : 1);
}

function selfCheck() {
  const problems = [];
  try {
    if (new URL(SUPABASE_URL).protocol !== 'https:')
      problems.push('SUPABASE_URL debe empezar con https://');
  } catch {
    problems.push('SUPABASE_URL no es una URL válida');
  }
  try {
    checkDistinctEmails();
  } catch (error) {
    problems.push(error.message);
  }
  for (const role of ['fleet_admin', 'manager', 'operator', 'driver']) {
    if (!Array.isArray(MATRIX[role])) problems.push(`expected-capabilities.json no tiene ${role}`);
  }
  for (const file of [
    resolve(WEB, 'vitest.supabase.config.ts'),
    resolve(WEB, 'src/data/contract/run-supabase.contract.ts'),
    resolve(WEB, 'src/data/contract/repository-contract.ts'),
  ]) {
    if (!existsSync(file)) problems.push(`falta ${file}`);
  }
  if (problems.length > 0) {
    console.error(`Autocomprobación fallida:\n  ${problems.join('\n  ')}`);
    process.exit(2);
  }
  // The SQL of a sample ledger, to prove the restart path loads.
  const sample = cleanupSql({
    run: 'XXXXX',
    entries: [{ op: 'create', table: 'fleets', id: '00000000-0000-0000-0000-000000000000' }],
  });
  if (!sample.includes('delete from public.fleets')) problems.push('cleanupSql');
  console.log(`Proyecto: ${SUPABASE_URL}`);
  console.log('Autocomprobación correcta (sin red ni escrituras).');
  if (readLedger())
    console.log(`Hay un registro pendiente: ${LEDGER_FILE} (la próxima corrida lo limpia).`);
}

if (SELF_CHECK) {
  selfCheck();
} else {
  main().catch((error) => {
    if (error instanceof Abort) {
      printSummary(null, null, []);
      console.error(`\nABORTADO: ${error.message}`);
      process.exit(2);
    }
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
