import type {
  MovementKind,
  PurchaseFileKind,
  PurchaseOrderStatus,
  DiagnosisStatus,
  WorkOrderStatus,
  PartFileKind,
  Capability,
  EmployeeRoleCode,
  FuelType,
  MaintenanceStatus,
  UserRole,
  VehicleStatus,
  VehicleType,
} from './enums';

/** ISO 8601 date-time string. */
export type IsoDateTime = string;
/** ISO 8601 calendar date (YYYY-MM-DD). */
export type IsoDate = string;

interface Timestamps {
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface AppUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  /** What this user may do (from the role, empty when inactive). See domain/permissions.ts. */
  capabilities: Capability[];
}

/** A row of the Usuarios screen (list_users() in Supabase). */
export interface ManagedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export interface Fleet extends Timestamps {
  id: string;
  name: string;
  /** Owner of the fleet (each fleet belongs to a different owner). */
  ownerName: string;
  description: string | null;
}

export interface FleetWithStats extends Fleet {
  vehicleCount: number;
}

/** Reference to a file kept in file storage (IndexedDB in mock mode, Supabase Storage later). */
export interface StoredFileRef {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: IsoDateTime;
}

export interface Vehicle extends Timestamps {
  id: string;
  fleetId: string;
  /** Company code, unique (e.g. F1-007). Stored uppercase. */
  internalCode: string;
  /** License plate, unique. Stored uppercase. */
  plate: string;
  /** Chassis / VIN number (número de bastidor). */
  vin: string | null;
  /** Brand and model (vehicle_models). */
  modelId: string;
  /** Read-only, from vehicle_models (joined when reading). */
  brand: string;
  /** Read-only, from vehicle_models (joined when reading). */
  model: string;
  year: number;
  color: string | null;
  type: VehicleType;
  fuelType: FuelType;
  mileageKm: number;
  status: VehicleStatus;
  notes: string | null;
  /** Expiration date of the circulation card (tarjeta de circulación). */
  circulationCardExpiresOn: IsoDate | null;
  /** Photo or PDF of the circulation card. */
  circulationCard: StoredFileRef | null;
  /** Truck photos, oldest first. When there are photos, exactly one is primary. */
  photos: VehiclePhoto[];
  /** Photo of the license plate (one at most). */
  plateImage: StoredFileRef | null;
}

/** A photo of the truck. The primary one is shown as the thumbnail in the vehicle list. */
export interface VehiclePhoto {
  id: string;
  file: StoredFileRef;
  isPrimary: boolean;
  createdAt: IsoDateTime;
}

/** A part of the catalog (phase B). The internal code is the business key of the inventory. */
export interface Part extends Timestamps {
  id: string;
  /** Upper case, single spaces; unique. Never the supplier's code. */
  internalCode: string;
  name: string;
  description: string | null;
  categoryId: string;
  unitId: string;
  /** Minimum stock (>= 0, up to 2 decimals). */
  minStock: number;
  notes: string | null;
  isActive: boolean;
}

/** Photo, datasheet or other file of a catalog part. */
export interface PartFile {
  id: string;
  partId: string;
  kind: PartFileKind;
  file: StoredFileRef;
  createdAt: IsoDateTime;
}

/** A vehicle model that accepts the part, with an optional range of years [Supuesto 2]. */
export interface PartCompatibility {
  partId: string;
  vehicleModelId: string;
  yearFrom: number | null;
  yearTo: number | null;
}

export interface Supplier extends Timestamps {
  id: string;
  name: string;
  /** NIT or NRC. */
  taxId: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface SupplierBranch extends Timestamps {
  id: string;
  supplierId: string;
  name: string;
  address: string | null;
  phone: string | null;
  isActive: boolean;
}

/** A supplier's salesperson. Their branch comes from the assignments (process 8). */
export interface Salesperson extends Timestamps {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  isActive: boolean;
}

/** Where a salesperson worked and since when; the current one has no assignedTo. */
export interface SalespersonAssignment extends Timestamps {
  id: string;
  salespersonId: string;
  branchId: string;
  assignedFrom: IsoDate;
  assignedTo: IsoDate | null;
}

/** A part a supplier sells, with its own code and list price. */
export interface SupplierPart extends Timestamps {
  supplierId: string;
  partId: string;
  supplierPartCode: string | null;
  /** USD, >= 0. */
  listPrice: number | null;
  listPriceOn: IsoDate | null;
  leadTimeDays: number | null;
}

/**
 * How a maintenance repeats. Only calendar months exist today; the union is ready for a
 * mileage-based rule later, e.g. `{ unit: 'km'; every: number }` (not implemented yet).
 */
export type MaintenanceRecurrence = { unit: 'months'; every: number };

export interface Maintenance extends Timestamps {
  id: string;
  vehicleId: string;
  /** Groups the occurrences of a repeating maintenance (its history). */
  seriesId: string;
  /** Phase E: the maintenance type (null: a maintenance without type). */
  maintenanceTypeId: string | null;
  title: string;
  description: string | null;
  status: MaintenanceStatus;
  scheduledOn: IsoDate;
  /** Null: does not repeat. */
  recurrence: MaintenanceRecurrence | null;
  /** Notes written when scheduling. */
  notes: string | null;
  // Filled when marked as done:
  completedOn: IsoDate | null;
  /** Odometer at the time of the service. */
  mileageKm: number | null;
  costUsd: number | null;
  completionNotes: string | null;
}

/** employee_roles: fixed catalog (Comprador, Mecánico, Piloto, Administrador). */
export interface EmployeeRole {
  id: string;
  code: EmployeeRoleCode;
  name: string;
}

/** A person who works for the business. Not an app user, though it may be linked to one. */
export interface Employee extends Timestamps {
  id: string;
  fullName: string;
  phone: string | null;
  roleId: string;
  /** Read-only, from employee_roles (joined when reading). */
  roleCode: EmployeeRoleCode;
  /** Direct supervisor. The hierarchy never has a cycle. */
  supervisorId: string | null;
  /** Linked app account (profiles.id). Only users.manage changes it. */
  profileId: string | null;
  isActive: boolean;
}

export interface VehicleModel extends Timestamps {
  id: string;
  brand: string;
  model: string;
}

export interface VehicleModelWithStats extends VehicleModel {
  vehicleCount: number;
  /** Catalog parts compatible with the model. */
  partCount: number;
}

export interface PartCategory extends Timestamps {
  id: string;
  name: string;
}

export interface UnitOfMeasure extends Timestamps {
  id: string;
  code: string;
  name: string;
}

export interface MaintenanceType extends Timestamps {
  id: string;
  name: string;
  description: string | null;
  /** 1 to 24, or null when it has no fixed frequency. */
  frequencyMonths: number | null;
  isActive: boolean;
}

/** Who drives a vehicle and since when (vehicle_drivers). Current = no assignedTo. */
export interface VehicleDriverAssignment extends Timestamps {
  id: string;
  vehicleId: string;
  employeeId: string;
  assignedFrom: IsoDate;
  assignedTo: IsoDate | null;
}

/** A purchase order (process 3). Shown as OC-000123; the total comes from a view. */
export interface PurchaseOrder extends Timestamps {
  id: string;
  number: number;
  supplierId: string;
  /** Employee who buys. */
  buyerId: string;
  /** Informative [Supuesto 5]. */
  vehicleId: string | null;
  maintenanceId: string | null;
  /** Set by approve_diagnosis for the purchase of shortages (never with maintenanceId). */
  diagnosisId: string | null;
  status: PurchaseOrderStatus;
  orderedOn: IsoDate | null;
  receivedOn: IsoDate | null;
  invoiceNumber: string | null;
  invoiceDate: IsoDate | null;
  notes: string | null;
  /** App account that created it. */
  createdBy: string;
}

export interface PurchaseOrderItem extends Timestamps {
  id: string;
  purchaseOrderId: string;
  partId: string;
  quantity: number;
  /** USD, the price of that day (never recalculated). */
  unitPrice: number;
}

export interface PurchaseOrderFile {
  id: string;
  purchaseOrderId: string;
  kind: PurchaseFileKind;
  file: StoredFileRef;
  createdAt: IsoDateTime;
}

/** purchase_order_totals: never stored. */
export interface PurchaseOrderTotal {
  purchaseOrderId: string;
  itemsCount: number;
  total: number;
}

/** A row of the inventory ledger (append-only). */
export interface InventoryMovement {
  id: string;
  partId: string;
  /** Positive enters, negative leaves. */
  quantityDelta: number;
  kind: MovementKind;
  purchaseOrderItemId: string | null;
  workOrderItemId: string | null;
  reason: string | null;
  movedOn: IsoDate;
  createdBy: string;
  createdAt: IsoDateTime;
}

/** inventory_stock: the sum of the movements, never stored. */
export interface InventoryStock {
  partId: string;
  stock: number;
  minStock: number;
  belowMin: boolean;
}

/** part_last_purchase_price: the most recent received price of a part [Supuesto 6]. */
export interface PartLastPrice {
  partId: string;
  unitPrice: number;
  receivedOn: IsoDate | null;
}

/** A corrective diagnosis (process 1). Approved only by approve_diagnosis. */
export interface Diagnosis extends Timestamps {
  id: string;
  vehicleId: string;
  /** Employee who reports it. */
  reportedBy: string;
  diagnosedOn: IsoDate;
  mileageKm: number | null;
  findings: string;
  status: DiagnosisStatus;
  notes: string | null;
}

/** A part the diagnosis asks for (one row per part). */
export interface DiagnosisItem extends Timestamps {
  diagnosisId: string;
  partId: string;
  quantity: number;
}

/** A work order (process 4). Shown as OT-000123; the cost comes from a view. */
export interface WorkOrder extends Timestamps {
  id: string;
  number: number;
  vehicleId: string;
  /** Active employee with the mechanic role [Supuesto 3]. */
  mechanicId: string;
  diagnosisId: string | null;
  maintenanceId: string | null;
  status: WorkOrderStatus;
  openedOn: IsoDate;
  closedOn: IsoDate | null;
  mileageKm: number | null;
  description: string | null;
  notes: string | null;
  createdBy: string;
}

export interface WorkOrderItem extends Timestamps {
  id: string;
  workOrderId: string;
  partId: string;
  quantity: number;
  /** USD; by default the last received purchase price [Supuesto 6]. */
  unitCost: number;
}

/** work_order_totals: never stored. */
export interface WorkOrderTotal {
  workOrderId: string;
  itemsCount: number;
  totalCost: number;
}

/** vehicle_part_history: items of the closed work orders of a vehicle. */
export interface VehiclePartHistoryRow {
  vehicleId: string;
  partId: string;
  workOrderId: string;
  workOrderNumber: number;
  quantity: number;
  unitCost: number;
  closedOn: IsoDate | null;
}

/** What is missing of a part (approve_diagnosis and insufficient_stock). */
export interface PartShortage {
  partId: string;
  missing: number;
}

/** approve_diagnosis: the documents it created. */
export interface ApproveDiagnosisResult {
  workOrderId: string;
  /** The first purchase of shortages, or null. */
  purchaseOrderId: string | null;
  purchaseOrderIds: string[];
  shortages: PartShortage[];
  /** Parts no active supplier sells: they are bought by hand. */
  shortagesWithoutSupplier: PartShortage[];
}

/** A suggested part of a maintenance type (process 2). */
export interface MaintenanceTypePart extends Timestamps {
  maintenanceTypeId: string;
  partId: string;
  quantity: number;
}

export type AuditAction = 'insert' | 'update' | 'delete';

/** A row of the audit log (append-only; read with audit.read). */
export interface AuditEntry {
  id: string;
  tableName: string;
  recordId: string;
  action: AuditAction;
  /** App account, or null for system changes. */
  changedBy: string | null;
  changedAt: IsoDateTime;
  /** Insert: {after}; delete: {before}; update: the changed columns {before, after}. */
  details: Record<string, unknown>;
}
