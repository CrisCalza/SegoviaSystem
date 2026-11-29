import { z } from 'zod';
import type { TablesUpdate } from '@/types/database';
import {
  EMPLOYEE_ROLE_CODES,
  FUEL_TYPES,
  MAINTENANCE_STATUSES,
  MOVEMENT_KINDS,
  PURCHASE_FILE_KINDS,
  PURCHASE_ORDER_STATUSES,
  PART_FILE_KINDS,
  VEHICLE_STATUSES,
  VEHICLE_TYPES,
  type Employee,
  type EmployeeRole,
  type Fleet,
  type FleetWithStats,
  type Maintenance,
  type MaintenanceType,
  type Part,
  type InventoryMovement,
  type InventoryStock,
  type PartLastPrice,
  type PurchaseOrder,
  type PurchaseOrderFile,
  type PurchaseOrderItem,
  type PurchaseOrderTotal,
  type PartCategory,
  type PartCompatibility,
  type PartFile,
  type Salesperson,
  type SalespersonAssignment,
  type Supplier,
  type SupplierBranch,
  type SupplierPart,
  type StoredFileRef,
  type UnitOfMeasure,
  type Vehicle,
  type VehicleDriverAssignment,
  type VehicleModel,
  type VehicleModelWithStats,
} from '@/domain';

/**
 * Database rows (snake_case, as PostgREST returns them) to the camelCase domain types. Every
 * row is validated with zod: a column renamed in a migration fails loudly here instead of
 * showing empty fields. numeric columns can arrive as strings: z.coerce handles both.
 */

const id = z.string();
const text = z.string();
const nullableText = z.string().nullable();
const timestamp = z.string();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.coerce.number();
const count = z.array(z.object({ count: z.coerce.number() })).optional();

const timestamps = { created_at: timestamp, updated_at: timestamp };

export const fleetRow = z.object({
  id,
  name: text,
  owner_name: text,
  description: nullableText,
  ...timestamps,
});
export function toFleet(raw: unknown): Fleet {
  const r = fleetRow.parse(raw);
  return {
    id: r.id,
    name: r.name,
    ownerName: r.owner_name,
    description: r.description,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const fleetStatsRow = fleetRow.extend({ vehicle_count: z.coerce.number() });
export function toFleetWithStats(raw: unknown): FleetWithStats {
  const r = fleetStatsRow.parse(raw);
  return { ...toFleet(r), vehicleCount: r.vehicle_count };
}

const photoRow = z.object({
  id,
  storage_path: text,
  file_name: text,
  mime_type: text,
  size_bytes: z.coerce.number(),
  is_primary: z.boolean(),
  created_at: timestamp,
  updated_at: timestamp,
});

export const vehicleRow = z.object({
  id,
  fleet_id: id,
  internal_code: text,
  plate: text,
  vin: nullableText,
  model_id: id,
  year: z.coerce.number(),
  color: nullableText,
  type: z.enum(VEHICLE_TYPES),
  fuel_type: z.enum(FUEL_TYPES),
  mileage_km: z.coerce.number(),
  status: z.enum(VEHICLE_STATUSES),
  notes: nullableText,
  circulation_card_expires_on: isoDate.nullable(),
  circulation_card_path: nullableText,
  circulation_card_file_name: nullableText,
  circulation_card_mime_type: nullableText,
  circulation_card_size_bytes: z.coerce.number().nullable(),
  circulation_card_uploaded_at: nullableText,
  plate_image_path: nullableText,
  plate_image_file_name: nullableText,
  plate_image_mime_type: nullableText,
  plate_image_size_bytes: z.coerce.number().nullable(),
  plate_image_uploaded_at: nullableText,
  vehicle_models: z.object({ brand: text, model: text }).nullable(),
  vehicle_photos: z.array(photoRow).optional(),
  ...timestamps,
});

/** The columns every vehicle read needs: the row, brand and model, and the truck photos. */
export const VEHICLE_SELECT = '*, vehicle_models(brand, model), vehicle_photos(*)';

function fileRef(
  path: string | null,
  fileName: string | null,
  mimeType: string | null,
  size: number | null,
  uploadedAt: string | null,
): StoredFileRef | null {
  if (!path) return null;
  return {
    id: path,
    fileName: fileName ?? path.slice(path.lastIndexOf('/') + 1),
    mimeType: mimeType ?? 'application/octet-stream',
    sizeBytes: size ?? 0,
    uploadedAt: uploadedAt ?? '',
  };
}

export function toVehicle(raw: unknown): Vehicle {
  const r = vehicleRow.parse(raw);
  const photos = [...(r.vehicle_photos ?? [])]
    // Oldest first, like the demo layer (the oldest remaining one inherits "primary").
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
    .map((p) => ({
      id: p.id,
      isPrimary: p.is_primary,
      createdAt: p.created_at,
      file: {
        id: p.storage_path,
        fileName: p.file_name,
        mimeType: p.mime_type,
        sizeBytes: p.size_bytes,
        uploadedAt: p.created_at,
      },
    }));
  return {
    id: r.id,
    fleetId: r.fleet_id,
    internalCode: r.internal_code,
    plate: r.plate,
    vin: r.vin,
    modelId: r.model_id,
    brand: r.vehicle_models?.brand ?? '',
    model: r.vehicle_models?.model ?? '',
    year: r.year,
    color: r.color,
    type: r.type,
    fuelType: r.fuel_type,
    mileageKm: r.mileage_km,
    status: r.status,
    notes: r.notes,
    circulationCardExpiresOn: r.circulation_card_expires_on,
    circulationCard: fileRef(
      r.circulation_card_path,
      r.circulation_card_file_name,
      r.circulation_card_mime_type,
      r.circulation_card_size_bytes,
      r.circulation_card_uploaded_at,
    ),
    photos,
    plateImage: fileRef(
      r.plate_image_path,
      r.plate_image_file_name,
      r.plate_image_mime_type,
      r.plate_image_size_bytes,
      r.plate_image_uploaded_at,
    ),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Domain vehicle fields → columns (only the ones present: updates are partial). */
export function vehicleColumns(input: Partial<Vehicle>): TablesUpdate<'vehicles'> {
  const row: TablesUpdate<'vehicles'> = {};
  if (input.fleetId !== undefined) row.fleet_id = input.fleetId;
  if (input.internalCode !== undefined) row.internal_code = input.internalCode;
  if (input.plate !== undefined) row.plate = input.plate;
  if (input.vin !== undefined) row.vin = input.vin;
  if (input.modelId !== undefined) row.model_id = input.modelId;
  if (input.year !== undefined) row.year = input.year;
  if (input.color !== undefined) row.color = input.color;
  if (input.type !== undefined) row.type = input.type;
  if (input.fuelType !== undefined) row.fuel_type = input.fuelType;
  if (input.mileageKm !== undefined) row.mileage_km = input.mileageKm;
  if (input.status !== undefined) row.status = input.status;
  if (input.notes !== undefined) row.notes = input.notes;
  if (input.circulationCardExpiresOn !== undefined) {
    row.circulation_card_expires_on = input.circulationCardExpiresOn;
  }
  return row;
}

export const maintenanceRow = z.object({
  id,
  vehicle_id: id,
  series_id: id,
  // Phase E adds the column; before its migration it is missing.
  maintenance_type_id: id.nullable().optional(),
  title: text,
  description: nullableText,
  status: z.enum(MAINTENANCE_STATUSES),
  scheduled_on: isoDate,
  recurrence_unit: z.literal('months').nullable(),
  recurrence_every: z.coerce.number().nullable(),
  notes: nullableText,
  completed_on: isoDate.nullable(),
  mileage_km: z.coerce.number().nullable(),
  cost: money.nullable(),
  completion_notes: nullableText,
  ...timestamps,
});

export function toMaintenance(raw: unknown): Maintenance {
  const r = maintenanceRow.parse(raw);
  return {
    id: r.id,
    vehicleId: r.vehicle_id,
    seriesId: r.series_id,
    maintenanceTypeId: r.maintenance_type_id ?? null,
    title: r.title,
    description: r.description,
    status: r.status,
    scheduledOn: r.scheduled_on,
    recurrence:
      r.recurrence_unit && r.recurrence_every !== null
        ? { unit: r.recurrence_unit, every: r.recurrence_every }
        : null,
    notes: r.notes,
    completedOn: r.completed_on,
    mileageKm: r.mileage_km,
    costUsd: r.cost,
    completionNotes: r.completion_notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function maintenanceColumns(input: Partial<Maintenance>): TablesUpdate<'maintenances'> {
  const row: TablesUpdate<'maintenances'> = {};
  if (input.vehicleId !== undefined) row.vehicle_id = input.vehicleId;
  if (input.title !== undefined) row.title = input.title;
  if (input.description !== undefined) row.description = input.description;
  if (input.scheduledOn !== undefined) row.scheduled_on = input.scheduledOn;
  if (input.notes !== undefined) row.notes = input.notes;
  if (input.recurrence !== undefined) {
    row.recurrence_unit = input.recurrence?.unit ?? null;
    row.recurrence_every = input.recurrence?.every ?? null;
  }
  if (input.maintenanceTypeId !== undefined) {
    // Not in database.ts until db:types runs after the phase E migration.
    (row as Record<string, unknown>).maintenance_type_id = input.maintenanceTypeId;
  }
  return row;
}

const employeeRoleRow = z.object({
  id,
  code: z.enum(EMPLOYEE_ROLE_CODES),
  name: text,
});
export function toEmployeeRole(raw: unknown): EmployeeRole {
  const r = employeeRoleRow.parse(raw);
  return { id: r.id, code: r.code, name: r.name };
}

export const EMPLOYEE_SELECT = '*, employee_roles(code)';
const employeeRow = z.object({
  id,
  full_name: text,
  phone: nullableText,
  role_id: id,
  supervisor_id: id.nullable(),
  profile_id: id.nullable(),
  is_active: z.boolean(),
  employee_roles: z.object({ code: z.enum(EMPLOYEE_ROLE_CODES) }).nullable(),
  ...timestamps,
});
export function toEmployee(raw: unknown): Employee {
  const r = employeeRow.parse(raw);
  return {
    id: r.id,
    fullName: r.full_name,
    phone: r.phone,
    roleId: r.role_id,
    roleCode: r.employee_roles?.code ?? 'driver',
    supervisorId: r.supervisor_id,
    profileId: r.profile_id,
    isActive: r.is_active,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function employeeColumns(input: Partial<Employee>): TablesUpdate<'employees'> {
  const row: TablesUpdate<'employees'> = {};
  if (input.fullName !== undefined) row.full_name = input.fullName.trim();
  if (input.phone !== undefined) row.phone = input.phone?.trim() || null;
  if (input.roleId !== undefined) row.role_id = input.roleId;
  if (input.supervisorId !== undefined) row.supervisor_id = input.supervisorId;
  if (input.isActive !== undefined) row.is_active = input.isActive;
  return row;
}

const vehicleModelRow = z.object({ id, brand: text, model: text, ...timestamps });
export function toVehicleModel(raw: unknown): VehicleModel {
  const r = vehicleModelRow.parse(raw);
  return {
    id: r.id,
    brand: r.brand,
    model: r.model,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
export function toVehicleModelWithStats(raw: unknown): VehicleModelWithStats {
  const r = vehicleModelRow.extend({ vehicles: count, part_compatibility: count }).parse(raw);
  return {
    ...toVehicleModel(r),
    vehicleCount: r.vehicles?.[0]?.count ?? 0,
    partCount: r.part_compatibility?.[0]?.count ?? 0,
  };
}

const partCategoryRow = z.object({ id, name: text, ...timestamps });
export function toPartCategory(raw: unknown): PartCategory {
  const r = partCategoryRow.parse(raw);
  return { id: r.id, name: r.name, createdAt: r.created_at, updatedAt: r.updated_at };
}

const unitRow = z.object({ id, code: text, name: text, ...timestamps });
export function toUnit(raw: unknown): UnitOfMeasure {
  const r = unitRow.parse(raw);
  return { id: r.id, code: r.code, name: r.name, createdAt: r.created_at, updatedAt: r.updated_at };
}

const maintenanceTypeRow = z.object({
  id,
  name: text,
  description: nullableText,
  frequency_months: z.coerce.number().nullable(),
  is_active: z.boolean(),
  ...timestamps,
});
export function toMaintenanceType(raw: unknown): MaintenanceType {
  const r = maintenanceTypeRow.parse(raw);
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    frequencyMonths: r.frequency_months,
    isActive: r.is_active,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const vehicleDriverRow = z.object({
  id,
  vehicle_id: id,
  employee_id: id,
  assigned_from: isoDate,
  assigned_to: isoDate.nullable(),
  ...timestamps,
});
export function toVehicleDriver(raw: unknown): VehicleDriverAssignment {
  const r = vehicleDriverRow.parse(raw);
  return {
    id: r.id,
    vehicleId: r.vehicle_id,
    employeeId: r.employee_id,
    assignedFrom: r.assigned_from,
    assignedTo: r.assigned_to,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Sorting the database result like the demo layer does. */
export const byText = (a: string, b: string) => a.localeCompare(b, 'es', { numeric: true });

// Phase B ---------------------------------------------------------------------

const trimmed = (value: string | null | undefined) =>
  value === undefined ? undefined : value?.trim() || null;
const definedOnly = (row: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined));

const partRow = z.object({
  id,
  internal_code: text,
  name: text,
  description: nullableText,
  category_id: id,
  unit_id: id,
  min_stock: money,
  notes: nullableText,
  is_active: z.boolean(),
  ...timestamps,
});
export function toPart(raw: unknown): Part {
  const r = partRow.parse(raw);
  return {
    id: r.id,
    internalCode: r.internal_code,
    name: r.name,
    description: r.description,
    categoryId: r.category_id,
    unitId: r.unit_id,
    minStock: r.min_stock,
    notes: r.notes,
    isActive: r.is_active,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
export function partColumns(input: Partial<Part>): Record<string, unknown> {
  return definedOnly({
    internal_code: input.internalCode,
    name: input.name?.trim(),
    description: trimmed(input.description),
    category_id: input.categoryId,
    unit_id: input.unitId,
    min_stock: input.minStock,
    notes: trimmed(input.notes),
    is_active: input.isActive,
  });
}

const partFileRow = z.object({
  id,
  part_id: id,
  kind: z.enum(PART_FILE_KINDS),
  storage_path: text,
  file_name: text,
  mime_type: text,
  size_bytes: z.coerce.number(),
  created_at: timestamp,
});
export function toPartFile(raw: unknown): PartFile {
  const r = partFileRow.parse(raw);
  return {
    id: r.id,
    partId: r.part_id,
    kind: r.kind,
    createdAt: r.created_at,
    file: {
      id: r.storage_path,
      fileName: r.file_name,
      mimeType: r.mime_type,
      sizeBytes: r.size_bytes,
      uploadedAt: r.created_at,
    },
  };
}

const compatibilityRow = z.object({
  part_id: id,
  vehicle_model_id: id,
  year_from: z.coerce.number().nullable(),
  year_to: z.coerce.number().nullable(),
});
export function toPartCompatibility(raw: unknown): PartCompatibility {
  const r = compatibilityRow.parse(raw);
  return {
    partId: r.part_id,
    vehicleModelId: r.vehicle_model_id,
    yearFrom: r.year_from,
    yearTo: r.year_to,
  };
}

const supplierRow = z.object({
  id,
  name: text,
  tax_id: nullableText,
  phone: nullableText,
  email: nullableText,
  notes: nullableText,
  is_active: z.boolean(),
  ...timestamps,
});
export function toSupplier(raw: unknown): Supplier {
  const r = supplierRow.parse(raw);
  return {
    id: r.id,
    name: r.name,
    taxId: r.tax_id,
    phone: r.phone,
    email: r.email,
    notes: r.notes,
    isActive: r.is_active,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
export function supplierColumns(input: Partial<Supplier>): Record<string, unknown> {
  return definedOnly({
    name: input.name?.trim(),
    tax_id: trimmed(input.taxId),
    phone: trimmed(input.phone),
    email: trimmed(input.email),
    notes: trimmed(input.notes),
    is_active: input.isActive,
  });
}

const branchRow = z.object({
  id,
  supplier_id: id,
  name: text,
  address: nullableText,
  phone: nullableText,
  is_active: z.boolean(),
  ...timestamps,
});
export function toSupplierBranch(raw: unknown): SupplierBranch {
  const r = branchRow.parse(raw);
  return {
    id: r.id,
    supplierId: r.supplier_id,
    name: r.name,
    address: r.address,
    phone: r.phone,
    isActive: r.is_active,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
export function branchColumns(input: Partial<SupplierBranch>): Record<string, unknown> {
  return definedOnly({
    supplier_id: input.supplierId,
    name: input.name?.trim(),
    address: trimmed(input.address),
    phone: trimmed(input.phone),
    is_active: input.isActive,
  });
}

const salespersonRow = z.object({
  id,
  full_name: text,
  phone: nullableText,
  email: nullableText,
  is_active: z.boolean(),
  ...timestamps,
});
export function toSalesperson(raw: unknown): Salesperson {
  const r = salespersonRow.parse(raw);
  return {
    id: r.id,
    fullName: r.full_name,
    phone: r.phone,
    email: r.email,
    isActive: r.is_active,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
export function salespersonColumns(input: Partial<Salesperson>): Record<string, unknown> {
  return definedOnly({
    full_name: input.fullName?.trim(),
    phone: trimmed(input.phone),
    email: trimmed(input.email),
    is_active: input.isActive,
  });
}

const assignmentRow = z.object({
  id,
  salesperson_id: id,
  branch_id: id,
  assigned_from: isoDate,
  assigned_to: isoDate.nullable(),
  ...timestamps,
});
export function toSalespersonAssignment(raw: unknown): SalespersonAssignment {
  const r = assignmentRow.parse(raw);
  return {
    id: r.id,
    salespersonId: r.salesperson_id,
    branchId: r.branch_id,
    assignedFrom: r.assigned_from,
    assignedTo: r.assigned_to,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const supplierPartRow = z.object({
  supplier_id: id,
  part_id: id,
  supplier_part_code: nullableText,
  list_price: money.nullable(),
  list_price_on: isoDate.nullable(),
  lead_time_days: z.coerce.number().nullable(),
  ...timestamps,
});
export function toSupplierPart(raw: unknown): SupplierPart {
  const r = supplierPartRow.parse(raw);
  return {
    supplierId: r.supplier_id,
    partId: r.part_id,
    supplierPartCode: r.supplier_part_code,
    listPrice: r.list_price,
    listPriceOn: r.list_price_on,
    leadTimeDays: r.lead_time_days,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// Phase C ---------------------------------------------------------------------

const purchaseOrderRow = z.object({
  id,
  number: z.coerce.number(),
  supplier_id: id,
  buyer_id: id,
  vehicle_id: id.nullable(),
  maintenance_id: id.nullable(),
  // Phase D adds the column; before its migration it is missing.
  diagnosis_id: id.nullable().optional(),
  status: z.enum(PURCHASE_ORDER_STATUSES),
  ordered_on: isoDate.nullable(),
  received_on: isoDate.nullable(),
  invoice_number: nullableText,
  invoice_date: isoDate.nullable(),
  notes: nullableText,
  created_by: id,
  ...timestamps,
});
export function toPurchaseOrder(raw: unknown): PurchaseOrder {
  const r = purchaseOrderRow.parse(raw);
  return {
    id: r.id,
    number: r.number,
    supplierId: r.supplier_id,
    buyerId: r.buyer_id,
    vehicleId: r.vehicle_id,
    maintenanceId: r.maintenance_id,
    diagnosisId: r.diagnosis_id ?? null,
    status: r.status,
    orderedOn: r.ordered_on,
    receivedOn: r.received_on,
    invoiceNumber: r.invoice_number,
    invoiceDate: r.invoice_date,
    notes: r.notes,
    createdBy: r.created_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
export function purchaseOrderColumns(input: Partial<PurchaseOrder>): Record<string, unknown> {
  return definedOnly({
    supplier_id: input.supplierId,
    buyer_id: input.buyerId,
    vehicle_id: input.vehicleId,
    maintenance_id: input.maintenanceId,
    notes: trimmed(input.notes),
  });
}

const purchaseItemRow = z.object({
  id,
  purchase_order_id: id,
  part_id: id,
  quantity: money,
  unit_price: money,
  ...timestamps,
});
export function toPurchaseItem(raw: unknown): PurchaseOrderItem {
  const r = purchaseItemRow.parse(raw);
  return {
    id: r.id,
    purchaseOrderId: r.purchase_order_id,
    partId: r.part_id,
    quantity: r.quantity,
    unitPrice: r.unit_price,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const purchaseFileRow = z.object({
  id,
  purchase_order_id: id,
  kind: z.enum(PURCHASE_FILE_KINDS),
  storage_path: text,
  file_name: text,
  mime_type: text,
  size_bytes: z.coerce.number(),
  created_at: timestamp,
});
export function toPurchaseFile(raw: unknown): PurchaseOrderFile {
  const r = purchaseFileRow.parse(raw);
  return {
    id: r.id,
    purchaseOrderId: r.purchase_order_id,
    kind: r.kind,
    createdAt: r.created_at,
    file: {
      id: r.storage_path,
      fileName: r.file_name,
      mimeType: r.mime_type,
      sizeBytes: r.size_bytes,
      uploadedAt: r.created_at,
    },
  };
}

const totalRow = z.object({
  purchase_order_id: id,
  items_count: z.coerce.number(),
  total: money,
});
export function toPurchaseTotal(raw: unknown): PurchaseOrderTotal {
  const r = totalRow.parse(raw);
  return { purchaseOrderId: r.purchase_order_id, itemsCount: r.items_count, total: r.total };
}

const movementRow = z.object({
  id,
  part_id: id,
  quantity_delta: money,
  kind: z.enum(MOVEMENT_KINDS),
  purchase_order_item_id: id.nullable(),
  work_order_item_id: id.nullable().optional(),
  reason: nullableText,
  moved_on: isoDate,
  created_by: id,
  created_at: timestamp,
});
export function toMovement(raw: unknown): InventoryMovement {
  const r = movementRow.parse(raw);
  return {
    id: r.id,
    partId: r.part_id,
    quantityDelta: r.quantity_delta,
    kind: r.kind,
    purchaseOrderItemId: r.purchase_order_item_id,
    workOrderItemId: r.work_order_item_id ?? null,
    reason: r.reason,
    movedOn: r.moved_on,
    createdBy: r.created_by,
    createdAt: r.created_at,
  };
}

const stockRow = z.object({
  part_id: id,
  stock: money,
  min_stock: money,
  below_min: z.boolean(),
});
export function toStock(raw: unknown): InventoryStock {
  const r = stockRow.parse(raw);
  return { partId: r.part_id, stock: r.stock, minStock: r.min_stock, belowMin: r.below_min };
}

const lastPriceRow = z.object({ part_id: id, unit_price: money, received_on: isoDate.nullable() });
export function toLastPrice(raw: unknown): PartLastPrice {
  const r = lastPriceRow.parse(raw);
  return { partId: r.part_id, unitPrice: r.unit_price, receivedOn: r.received_on };
}
