// Cleanup of the temporary objects of pnpm security:check and pnpm test:supabase (decision 198).
//
// Order: first the documents that give a vehicle history (process 7: work orders, diagnoses and
// purchases, with their items and files by cascade), then the vehicles (their photos,
// maintenances and driver assignments go by cascade), then the phase B objects (salespeople
// with their assignments, suppliers, parts), and at the end people, catalogs and fleets.
// vehicles_keep_history refuses a vehicle with documents (vehicle_has_history), and the foreign
// keys to parts, employees and catalogs are restrict: any other order leaves rows behind.

export const HISTORY_TABLES = ['work_orders', 'diagnoses', 'purchase_orders'];

export const CLEANUP_ORDER = [
  ...HISTORY_TABLES,
  'vehicles',
  'salespeople',
  'suppliers',
  'parts',
  'employees',
  'vehicle_models',
  'part_categories',
  'units_of_measure',
  'maintenance_types',
  'fleets',
];

/** The tables in cleanup order (unknown ones at the end, in the order given). */
export function inCleanupOrder(tables) {
  const known = CLEANUP_ORDER.filter((t) => tables.includes(t));
  return [...known, ...tables.filter((t) => !CLEANUP_ORDER.includes(t))];
}

/**
 * Deletes in cleanup order and retries once what failed (a dependency deleted later in the same
 * pass). `remove(table, ids)` returns the ids it could not delete. Returns what is still left.
 */
export async function deleteInOrder(rowsByTable, remove) {
  const left = new Map();
  for (const table of inCleanupOrder([...rowsByTable.keys()])) {
    const ids = rowsByTable.get(table) ?? [];
    if (ids.length === 0) continue;
    const failed = await remove(table, ids);
    if (failed.length > 0) left.set(table, failed);
  }
  const final = new Map();
  for (const table of inCleanupOrder([...left.keys()])) {
    const failed = await remove(table, left.get(table));
    if (failed.length > 0) final.set(table, failed);
  }
  return final;
}

const sql = (value) => `'${String(value).replace(/'/g, "''")}'`;
const uuidArray = (ids) => `array[${ids.map(sql).join(', ')}]::uuid[]`;

/**
 * One SQL block, ready for the SQL Editor, that removes the leftovers in cleanup order inside a
 * transaction. Before deleting, it checks that the rows that are NOT from the test are intact:
 * with `baseline` (counts of those tables when the run started), every count of the other rows
 * must match; with `nameGuard` ({table: {column, like}}), only rows whose name still carries the
 * test prefix are deleted.
 */
export function cleanupSqlBlock({ title, rowsByTable, baseline = null, nameGuard = {} }) {
  const tables = inCleanupOrder([...rowsByTable.keys()]).filter(
    (t) => (rowsByTable.get(t) ?? []).length > 0,
  );
  const lines = [`-- ${title}`, 'begin;', ''];
  const checks = tables.filter((t) => baseline && typeof baseline[t] === 'number');
  if (checks.length > 0) {
    lines.push(
      '-- 1. Comprobación previa: las filas que no son de la prueba siguen como al empezar.',
      'do $check$',
      'declare n bigint;',
      'begin',
    );
    for (const t of checks) {
      const ids = rowsByTable.get(t);
      lines.push(
        `  select count(*) into n from public.${t} where id <> all (${uuidArray(ids)});`,
        `  if n <> ${baseline[t]} then raise exception '${t}: % filas ajenas a la prueba (se esperaban ${baseline[t]}); no se borra nada', n; end if;`,
      );
    }
    lines.push('end;', '$check$;', '');
  }
  lines.push('-- 2. Documentos abiertos o en borrador: se anulan para poder borrarlos.');
  const where = (t) => {
    const guard = nameGuard[t];
    return `id = any (${uuidArray(rowsByTable.get(t))})${guard ? ` and ${guard.column} like ${sql(guard.like)}` : ''}`;
  };
  if (tables.includes('work_orders')) {
    lines.push(
      `update public.work_orders set status = 'cancelled' where ${where('work_orders')} and status in ('open', 'in_progress');`,
    );
  }
  if (tables.includes('purchase_orders')) {
    lines.push(
      `update public.purchase_orders set status = 'cancelled' where ${where('purchase_orders')} and status in ('draft', 'sent');`,
    );
  }
  lines.push(
    '',
    '-- 3. Borrado en orden: documentos, vehículos, fase B, personas, catálogos y flotas.',
  );
  for (const t of tables) lines.push(`delete from public.${t} where ${where(t)};`);
  lines.push(
    '',
    'commit;',
    '-- Una orden cerrada, una compra recibida o un diagnóstico aprobado no se pueden borrar (historial);',
    '-- si el bloque falla por eso, avísame. Archivos: en Storage, vacía las carpetas de los restos.',
  );
  return lines.join('\n');
}

/** Name columns that carry the test prefix, per table (for leftovers of earlier runs). */
export const NAME_COLUMNS = {
  fleets: 'name',
  employees: 'full_name',
  vehicle_models: 'brand',
  part_categories: 'name',
  units_of_measure: 'name',
  maintenance_types: 'name',
  parts: 'name',
  suppliers: 'name',
  salespeople: 'full_name',
  purchase_orders: 'notes',
  diagnoses: 'findings',
  work_orders: 'description',
};

/**
 * Leftovers of earlier runs, found by the name prefix (and, for vehicles, by their temporary
 * code or their temporary fleet). `existing` lists the tables that exist. Returns a Map
 * table → ids (empty when the database is clean).
 */
export async function findLeftovers(client, { prefix, existing, vehicleCode }) {
  const found = new Map();
  for (const [table, column] of Object.entries(NAME_COLUMNS)) {
    if (!existing.includes(table)) continue;
    const res = await client.from(table).select('id').like(column, `${prefix}%`).limit(500);
    if (res.error) throw new Error(`no se pudo buscar restos en ${table}: ${res.error.message}`);
    if (res.data.length > 0)
      found.set(
        table,
        res.data.map((r) => r.id),
      );
  }
  const fleets = found.get('fleets') ?? [];
  const vehicles = new Set();
  if (fleets.length > 0) {
    const res = await client.from('vehicles').select('id').in('fleet_id', fleets);
    for (const r of res.data ?? []) vehicles.add(r.id);
  }
  if (vehicleCode) {
    const res = await client.from('vehicles').select('id, internal_code, plate').limit(1000);
    for (const r of res.data ?? []) {
      if (vehicleCode.test(r.internal_code) && r.plate === r.internal_code) vehicles.add(r.id);
    }
  }
  if (vehicles.size > 0) found.set('vehicles', [...vehicles]);
  return found;
}
