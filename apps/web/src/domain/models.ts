import type {
  AttachmentKind,
  Capability,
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
  brand: string;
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

/** A purchased part in a vehicle's history. */
export interface Part extends Timestamps {
  id: string;
  vehicleId: string;
  name: string;
  /** Manufacturer / store code (código del repuesto). */
  partNumber: string | null;
  /** Where it was bought (dónde se compró). */
  purchasedFrom: string;
  purchasedOn: IsoDate | null;
  /** Greater than 0, up to 2 decimals (e.g. 4.5 liters). */
  quantity: number;
  /** USD, >= 0. Null when unknown. */
  unitCostUsd: number | null;
  notes: string | null;
}

export interface PartWithStats extends Part {
  attachmentCount: number;
}

/** Invoice, photo or other document attached to a part. */
export interface PartAttachment {
  id: string;
  partId: string;
  kind: AttachmentKind;
  file: StoredFileRef;
  createdAt: IsoDateTime;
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
