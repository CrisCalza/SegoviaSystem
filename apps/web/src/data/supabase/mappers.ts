import { z } from 'zod';
import type { TablesUpdate } from '@/types/database';
import {
  EMPLOYEE_ROLE_CODES,
  FUEL_TYPES,
  MAINTENANCE_STATUSES,
  VEHICLE_STATUSES,
  VEHICLE_TYPES,
  type Employee,
  type EmployeeRole,
  type Fleet,
  type FleetWithStats,
  type Maintenance,
  type MaintenanceType,
  type PartCategory,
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
  const r = vehicleModelRow.extend({ vehicles: count }).parse(raw);
  return { ...toVehicleModel(r), vehicleCount: r.vehicles?.[0]?.count ?? 0 };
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
