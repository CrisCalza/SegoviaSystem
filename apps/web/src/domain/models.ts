import type { FuelType, MaintenanceStatus, UserRole, VehicleStatus, VehicleType } from './enums';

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
}

export interface Part extends Timestamps {
  id: string;
  vehicleId: string;
  name: string;
  partNumber: string | null;
  installedOn: IsoDate | null;
  /** Next replacement due date; drives the "Próximo"/"Vencido" status. */
  nextReplacementOn: IsoDate | null;
  notes: string | null;
}

export interface PartAttachment {
  id: string;
  partId: string;
  fileName: string;
  /** Storage path (Supabase Storage later). */
  storagePath: string;
  mimeType: string;
  /** Invoice (factura) or other supporting document. */
  kind: 'invoice' | 'photo' | 'other';
  createdAt: IsoDateTime;
}

export interface Maintenance extends Timestamps {
  id: string;
  vehicleId: string;
  title: string;
  description: string | null;
  status: MaintenanceStatus;
  scheduledOn: IsoDate;
  completedOn: IsoDate | null;
  mileageKm: number | null;
  costUsd: number | null;
}
