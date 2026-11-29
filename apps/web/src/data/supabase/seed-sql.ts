import { createSeedData } from '@/data/seed';
import { daysBetween, todayIso } from '@/lib/calendar';

/**
 * Builds supabase/seed.sql from the mock seed (createSeedData), so the development
 * project gets exactly the same sample content as mock mode.
 *
 * - Fixed uuids (derived from the mock ids) for fleets, vehicles, parts, maintenances,
 *   employees and driver assignments, so the seed can run more than once.
 * - Catalog rows (vehicle models, categories, units, maintenance types) are matched by
 *   their natural key, never by a fixed id: vehicles find their model by brand and model
 *   (ignoring case), employees their role by code. So a model created earlier (for example
 *   by the backfill of migration 20261125140100) is reused, not duplicated.
 * - Dates relative to "today" are written as `public.sv_today() + N`, so they stay
 *   current whenever the seed is loaded (parts in the last 12 months, overdue and
 *   due-soon maintenances, driver assignments). Circulation card expiries are fixed dates,
 *   as in the mock.
 * - Every sample vehicle gets is_demo = true. Fleets and employees are not demo rows.
 *
 * Regenerate after changing the mock seed:
 *   pnpm --filter web exec vitest run src/data/supabase/seed-sql.test.ts -u
 */

/** Reference "now" used to turn mock dates into offsets from today. */
export const SEED_REFERENCE_NOW = new Date('2026-11-24T18:00:00Z');

type UuidKind =
  | 'fleet'
  | 'vehicle'
  | 'part'
  | 'maintenance'
  | 'series'
  | 'employee'
  | 'vehicleDriver'
  | 'supplier'
  | 'branch'
  | 'salesperson'
  | 'assignment'
  | 'purchaseOrder'
  | 'purchaseItem'
  | 'movement'
  | 'diagnosis'
  | 'workOrder'
  | 'workItem';

const UUID_PREFIX: Record<UuidKind, string> = {
  fleet: '10000000',
  vehicle: '20000000',
  part: '30000000',
  maintenance: '40000000',
  series: '50000000',
  employee: '60000000',
  vehicleDriver: '70000000',
  supplier: '80000000',
  branch: '81000000',
  salesperson: '82000000',
  assignment: '83000000',
  purchaseOrder: '90000000',
  purchaseItem: '91000000',
  movement: '92000000',
  diagnosis: '93000000',
  workOrder: '94000000',
  workItem: '95000000',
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
    employee: 0,
    vehicleDriver: 0,
    supplier: 0,
    branch: 0,
    salesperson: 0,
    assignment: 0,
    purchaseOrder: 0,
    purchaseItem: 0,
    movement: 0,
    diagnosis: 0,
    workOrder: 0,
    workItem: 0,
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

  const modelOf = new Map(seed.vehicleModels.map((m) => [m.id, m]));
  const roleOf = new Map(seed.employeeRoles.map((r) => [r.id, r.code]));

  const fleets = rows(
    seed.fleets.map((f) => [
      text(uuid('fleet', f.id)),
      text(f.name),
      text(f.ownerName),
      text(f.description),
    ]),
  );

  const vehicleModels = rows(seed.vehicleModels.map((m) => [text(m.brand), text(m.model)]));

  const vehicles = rows(
    seed.vehicles.map((v) => {
      const model = modelOf.get(v.modelId);
      if (!model) throw new Error(`Seed vehicle ${v.id} has an unknown model ${v.modelId}`);
      return [
        text(uuid('vehicle', v.id)),
        text(uuid('fleet', v.fleetId)),
        text(v.internalCode),
        text(v.plate),
        text(v.vin),
        text(model.brand),
        text(model.model),
        num(v.year),
        text(v.color),
        text(v.type),
        text(v.fuelType),
        num(v.mileageKm),
        text(v.status),
        text(v.notes),
        'true',
        v.circulationCardExpiresOn === null ? 'null' : `date ${text(v.circulationCardExpiresOn)}`,
      ];
    }),
  );

  // Employees in seed order: every supervisor comes before the people who report to them.
  const employees = rows(
    seed.employees.map((e) => [
      text(uuid('employee', e.id)),
      text(e.fullName),
      text(e.phone),
      text(roleOf.get(e.roleId) ?? null),
      e.supervisorId === null ? 'null' : text(uuid('employee', e.supervisorId)),
      e.isActive ? 'true' : 'false',
    ]),
  );

  const partCategories = rows(seed.partCategories.map((c) => [text(c.name)]));
  const units = rows(seed.units.map((u) => [text(u.code), text(u.name)]));
  const maintenanceTypes = rows(
    seed.maintenanceTypes.map((m) => [text(m.name), text(m.description), num(m.frequencyMonths)]),
  );

  const vehicleDrivers = rows(
    seed.vehicleDrivers.map((d) => [
      text(uuid('vehicleDriver', d.id)),
      text(uuid('vehicle', d.vehicleId)),
      text(uuid('employee', d.employeeId)),
      relative(d.assignedFrom),
      relative(d.assignedTo),
    ]),
  );

  const categoryOf = new Map(seed.partCategories.map((c) => [c.id, c.name]));
  const unitOf = new Map(seed.units.map((u) => [u.id, u.code]));
  const parts = rows(
    seed.parts.map((p) => [
      text(uuid('part', p.id)),
      text(p.internalCode),
      text(p.name),
      text(p.description),
      text(categoryOf.get(p.categoryId) ?? null),
      text(unitOf.get(p.unitId) ?? null),
      num(p.minStock),
      text(p.notes),
      p.isActive ? 'true' : 'false',
    ]),
  );
  const compatibility = rows(
    seed.partCompatibility.map((c) => {
      const model = modelOf.get(c.vehicleModelId);
      if (!model) throw new Error(`Unknown model ${c.vehicleModelId}`);
      return [
        text(uuid('part', c.partId)),
        text(model.brand),
        text(model.model),
        num(c.yearFrom),
        num(c.yearTo),
      ];
    }),
  );
  const suppliers = rows(
    seed.suppliers.map((s) => [
      text(uuid('supplier', s.id)),
      text(s.name),
      text(s.taxId),
      text(s.phone),
      text(s.email),
      text(s.notes),
    ]),
  );
  const branches = rows(
    seed.supplierBranches.map((b) => [
      text(uuid('branch', b.id)),
      text(uuid('supplier', b.supplierId)),
      text(b.name),
      text(b.address),
      text(b.phone),
    ]),
  );
  const salespeople = rows(
    seed.salespeople.map((s) => [
      text(uuid('salesperson', s.id)),
      text(s.fullName),
      text(s.phone),
      text(s.email),
    ]),
  );
  const salespersonAssignments = rows(
    seed.salespersonAssignments.map((a) => [
      text(uuid('assignment', a.id)),
      text(uuid('salesperson', a.salespersonId)),
      text(uuid('branch', a.branchId)),
      relative(a.assignedFrom),
      relative(a.assignedTo),
    ]),
  );
  const supplierParts = rows(
    seed.supplierParts.map((p) => [
      text(uuid('supplier', p.supplierId)),
      text(uuid('part', p.partId)),
      text(p.supplierPartCode),
      num(p.listPrice),
      relative(p.listPriceOn),
      num(p.leadTimeDays),
    ]),
  );

  const purchaseOrders = rows(
    seed.purchaseOrders.map((o) => [
      text(uuid('purchaseOrder', o.id)),
      num(o.number),
      text(uuid('supplier', o.supplierId)),
      text(uuid('employee', o.buyerId)),
      text(o.status),
      relative(o.orderedOn),
      relative(o.receivedOn),
      text(o.invoiceNumber),
      relative(o.invoiceDate),
      text(o.notes),
    ]),
  );
  const purchaseItems = rows(
    seed.purchaseOrderItems.map((i) => [
      text(uuid('purchaseItem', i.id)),
      text(uuid('purchaseOrder', i.purchaseOrderId)),
      text(uuid('part', i.partId)),
      num(i.quantity),
      num(i.unitPrice),
    ]),
  );
  const movements = rows(
    seed.inventoryMovements
      .filter((m) => m.kind !== 'work')
      .map((m) => [
        text(uuid('movement', m.id)),
        text(uuid('part', m.partId)),
        num(m.quantityDelta),
        text(m.kind),
        m.purchaseOrderItemId === null ? 'null' : text(uuid('purchaseItem', m.purchaseOrderItemId)),
        text(m.reason),
        relative(m.movedOn),
      ]),
  );

  const diagnoses = rows(
    seed.diagnoses.map((d) => [
      text(uuid('diagnosis', d.id)),
      text(uuid('vehicle', d.vehicleId)),
      text(uuid('employee', d.reportedBy)),
      relative(d.diagnosedOn),
      num(d.mileageKm),
      text(d.findings),
      text(d.status),
      text(d.notes),
    ]),
  );
  const diagnosisItems = rows(
    seed.diagnosisItems.map((i) => [
      text(uuid('diagnosis', i.diagnosisId)),
      text(uuid('part', i.partId)),
      num(i.quantity),
    ]),
  );
  const workOrders = rows(
    seed.workOrders.map((w) => [
      text(uuid('workOrder', w.id)),
      num(w.number),
      text(uuid('vehicle', w.vehicleId)),
      text(uuid('employee', w.mechanicId)),
      w.diagnosisId === null ? 'null' : text(uuid('diagnosis', w.diagnosisId)),
      text(w.status),
      relative(w.openedOn),
      relative(w.closedOn),
      num(w.mileageKm),
      text(w.description),
      text(w.notes),
    ]),
  );
  const workItems = rows(
    seed.workOrderItems.map((i) => [
      text(uuid('workItem', i.id)),
      text(uuid('workOrder', i.workOrderId)),
      text(uuid('part', i.partId)),
      num(i.quantity),
      num(i.unitCost),
    ]),
  );
  const workMovements = rows(
    seed.inventoryMovements
      .filter((m) => m.kind === 'work')
      .map((m) => [
        text(uuid('movement', m.id)),
        text(uuid('part', m.partId)),
        num(m.quantityDelta),
        text(uuid('workItem', m.workOrderItemId ?? '')),
        relative(m.movedOn),
      ]),
  );

  const typeName = (id: string) => seed.maintenanceTypes.find((m) => m.id === id)?.name ?? '';
  const typeParts = rows(
    seed.maintenanceTypeParts.map((p) => [
      text(typeName(p.maintenanceTypeId)),
      text(uuid('part', p.partId)),
      num(p.quantity),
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
-- Same content as mock mode: "Flota 1" with 19 vehicles and "Flota 2" with 6, their
-- 6 vehicle models, maintenances and driver assignments, 12 employees with their
-- supervisors, the catalogs (8 categories, 6 units, 4 maintenance types), 40 catalog
-- parts with their compatible models, 3 suppliers with 2 branches each, 6 salespeople
-- with their rotation and the parts each supplier sells.
-- Dates are relative to today in El Salvador (sv_today()).
--
-- Catalog rows are matched by their natural key (brand + model ignoring case, name,
-- code), never by a fixed id, so models and catalogs that already exist are reused.
-- Fleets, vehicles, employees, assignments, parts, suppliers and maintenances use fixed uuids +
-- "on conflict do nothing": running it again adds nothing, but it DOES bring back
-- sample vehicles that were deleted. To reload the sample vehicles, follow
-- docs/supabase-setup.md, "Reponer los vehículos de ejemplo".
-- =============================================================================

begin;

insert into public.fleets (id, name, owner_name, description) values
${fleets}
on conflict do nothing;

-- Vehicle models: unique on (lower(brand), lower(model)).
insert into public.vehicle_models (brand, model) values
${vehicleModels}
on conflict do nothing;

-- Vehicles find their model by brand and model, ignoring case.
insert into public.vehicles (
  id, fleet_id, internal_code, plate, vin, model_id, year, color, type, fuel_type,
  mileage_km, status, notes, is_demo, circulation_card_expires_on
)
select
  v.id::uuid, v.fleet_id::uuid, v.internal_code, v.plate, v.vin, m.id, v.year, v.color,
  v.type, v.fuel_type, v.mileage_km, v.status, v.notes, v.is_demo,
  v.circulation_card_expires_on::date
from (values
${vehicles}
) as v (
  id, fleet_id, internal_code, plate, vin, brand, model, year, color, type, fuel_type,
  mileage_km, status, notes, is_demo, circulation_card_expires_on
)
join public.vehicle_models m
  on lower(m.brand) = lower(v.brand) and lower(m.model) = lower(v.model)
on conflict do nothing;

-- Employees find their role by code (employee_roles is filled by the migration).
insert into public.employees (id, full_name, phone, role_id, supervisor_id, is_active)
select e.id::uuid, e.full_name, e.phone, r.id, e.supervisor_id::uuid, e.is_active
from (values
${employees}
) as e (id, full_name, phone, role_code, supervisor_id, is_active)
join public.employee_roles r on r.code = e.role_code
on conflict do nothing;

insert into public.part_categories (name) values
${partCategories}
on conflict do nothing;

insert into public.units_of_measure (code, name) values
${units}
on conflict do nothing;

insert into public.maintenance_types (name, description, frequency_months) values
${maintenanceTypes}
on conflict do nothing;

-- Driver assignments (the exclusion constraint also counts as a conflict).
insert into public.vehicle_drivers (id, vehicle_id, employee_id, assigned_from, assigned_to) values
${vehicleDrivers}
on conflict do nothing;

-- Parts catalog: category by name and unit by code.
insert into public.parts (
  id, internal_code, name, description, category_id, unit_id, min_stock, notes, is_active
)
select p.id::uuid, p.internal_code, p.name, p.description, c.id, u.id, p.min_stock, p.notes,
  p.is_active
from (values
${parts}
) as p (id, internal_code, name, description, category, unit, min_stock, notes, is_active)
join public.part_categories c on lower(c.name) = lower(p.category)
join public.units_of_measure u on u.code = p.unit
on conflict do nothing;

-- Compatible models, by brand and model.
insert into public.part_compatibility (part_id, vehicle_model_id, year_from, year_to)
select c.part_id::uuid, m.id, c.year_from::int, c.year_to::int
from (values
${compatibility}
) as c (part_id, brand, model, year_from, year_to)
join public.vehicle_models m
  on lower(m.brand) = lower(c.brand) and lower(m.model) = lower(c.model)
join public.parts p on p.id = c.part_id::uuid
on conflict do nothing;

insert into public.suppliers (id, name, tax_id, phone, email, notes) values
${suppliers}
on conflict do nothing;

insert into public.supplier_branches (id, supplier_id, name, address, phone) values
${branches}
on conflict do nothing;

insert into public.salespeople (id, full_name, phone, email) values
${salespeople}
on conflict do nothing;

-- Rotation history (the exclusion constraint also counts as a conflict).
insert into public.salesperson_assignments (id, salesperson_id, branch_id, assigned_from, assigned_to) values
${salespersonAssignments}
on conflict do nothing;

insert into public.supplier_parts (
  supplier_id, part_id, supplier_part_code, list_price, list_price_on, lead_time_days
)
select sp.supplier_id::uuid, sp.part_id::uuid, sp.code, sp.list_price, sp.list_price_on,
  sp.lead_time_days
from (values
${supplierParts}
) as sp (supplier_id, part_id, code, list_price, list_price_on, lead_time_days)
join public.parts p on p.id = sp.part_id::uuid
on conflict do nothing;

-- Purchases and the inventory ledger (phase C). The author is the first active Admin; with
-- no Admin these rows are skipped and a notice says so. Received orders and their movements
-- are inserted as the database owner (the guard and the append-only rule apply to the API).
do $seed$
declare
  author uuid := (
    select p.id from public.profiles p
    where p.role = 'fleet_admin' and p.is_active order by p.created_at, p.id limit 1
  );
begin
  if to_regclass('public.purchase_orders') is null then
    return;
  end if;
  if author is null then
    raise notice 'seed: no active fleet_admin; purchases and inventory movements skipped';
    return;
  end if;

  insert into public.purchase_orders (
    id, number, supplier_id, buyer_id, status, ordered_on, received_on, invoice_number,
    invoice_date, notes, created_by
  )
  select o.id::uuid, o.number, o.supplier_id::uuid, o.buyer_id::uuid, o.status, o.ordered_on,
    o.received_on, o.invoice_number, o.invoice_date, o.notes, author
  from (values
${purchaseOrders}
  ) as o (id, number, supplier_id, buyer_id, status, ordered_on, received_on, invoice_number,
    invoice_date, notes)
  on conflict do nothing;
  perform setval(
    'public.purchase_order_number_seq',
    greatest((select max(number) from public.purchase_orders), 1)
  );

  insert into public.purchase_order_items (id, purchase_order_id, part_id, quantity, unit_price)
  select i.id::uuid, i.order_id::uuid, i.part_id::uuid, i.quantity, i.unit_price
  from (values
${purchaseItems}
  ) as i (id, order_id, part_id, quantity, unit_price)
  join public.purchase_orders o on o.id = i.order_id::uuid
  on conflict do nothing;

  insert into public.inventory_movements (
    id, part_id, quantity_delta, kind, purchase_order_item_id, reason, moved_on, created_by
  )
  select m.id::uuid, m.part_id::uuid, m.delta, m.kind, m.item_id::uuid, m.reason, m.moved_on, author
  from (values
${movements}
  ) as m (id, part_id, delta, kind, item_id, reason, moved_on)
  join public.parts p on p.id = m.part_id::uuid
  on conflict do nothing;
end;
$seed$;

insert into public.maintenances (
  id, vehicle_id, series_id, title, description, status, scheduled_on,
  recurrence_unit, recurrence_every, notes, completed_on, mileage_km, cost, completion_notes
) values
${maintenances}
on conflict do nothing;

-- Suggested parts of the maintenance types (phase E), by type name.
do $seed$
begin
  if to_regclass('public.maintenance_type_parts') is null then
    return;
  end if;
  insert into public.maintenance_type_parts (maintenance_type_id, part_id, quantity)
  select mt.id, tp.part_id::uuid, tp.quantity
  from (values
${typeParts}
  ) as tp (type_name, part_id, quantity)
  join public.maintenance_types mt on lower(mt.name) = lower(tp.type_name)
  join public.parts p on p.id = tp.part_id::uuid
  on conflict do nothing;
end;
$seed$;

-- Diagnoses and work orders (phase D), in every state. Same author as the purchases; inserted
-- as the database owner (the guards apply to the API). The closed order's exits enter the
-- ledger as work movements.
do $seed$
declare
  author uuid := (
    select p.id from public.profiles p
    where p.role = 'fleet_admin' and p.is_active order by p.created_at, p.id limit 1
  );
begin
  if to_regclass('public.work_orders') is null or author is null then
    return;
  end if;

  insert into public.diagnoses (
    id, vehicle_id, reported_by, diagnosed_on, mileage_km, findings, status, notes
  )
  select d.id::uuid, d.vehicle_id::uuid, d.reported_by::uuid, d.diagnosed_on::date, d.mileage_km::int,
    d.findings, d.status, d.notes
  from (values
${diagnoses}
  ) as d (id, vehicle_id, reported_by, diagnosed_on, mileage_km, findings, status, notes)
  join public.vehicles v on v.id = d.vehicle_id::uuid
  on conflict do nothing;

  insert into public.diagnosis_items (diagnosis_id, part_id, quantity)
  select i.diagnosis_id::uuid, i.part_id::uuid, i.quantity
  from (values
${diagnosisItems}
  ) as i (diagnosis_id, part_id, quantity)
  join public.diagnoses d on d.id = i.diagnosis_id::uuid
  join public.parts p on p.id = i.part_id::uuid
  on conflict do nothing;

  insert into public.work_orders (
    id, number, vehicle_id, mechanic_id, diagnosis_id, status, opened_on, closed_on,
    mileage_km, description, notes, created_by
  )
  select w.id::uuid, w.number, w.vehicle_id::uuid, w.mechanic_id::uuid, w.diagnosis_id::uuid,
    w.status, w.opened_on::date, w.closed_on::date, w.mileage_km::int, w.description, w.notes,
    author
  from (values
${workOrders}
  ) as w (id, number, vehicle_id, mechanic_id, diagnosis_id, status, opened_on, closed_on,
    mileage_km, description, notes)
  join public.vehicles v on v.id = w.vehicle_id::uuid
  on conflict do nothing;
  perform setval(
    'public.work_order_number_seq',
    greatest((select max(number) from public.work_orders), 1)
  );

  insert into public.work_order_items (id, work_order_id, part_id, quantity, unit_cost)
  select i.id::uuid, i.order_id::uuid, i.part_id::uuid, i.quantity, i.unit_cost
  from (values
${workItems}
  ) as i (id, order_id, part_id, quantity, unit_cost)
  join public.work_orders w on w.id = i.order_id::uuid
  join public.parts p on p.id = i.part_id::uuid
  on conflict do nothing;

  insert into public.inventory_movements (
    id, part_id, quantity_delta, kind, work_order_item_id, moved_on, created_by
  )
  select m.id::uuid, m.part_id::uuid, m.delta, 'work', m.item_id::uuid, m.moved_on::date,
    author
  from (values
${workMovements}
  ) as m (id, part_id, delta, item_id, moved_on)
  join public.work_order_items i on i.id = m.item_id::uuid
  on conflict do nothing;
end;
$seed$;

commit;
`;
}
