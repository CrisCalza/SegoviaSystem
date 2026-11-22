import type { MaintenanceStatus, UserRole, VehicleStatus, VehicleType } from './enums';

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
  description: string | null;
}

export interface Vehicle extends Timestamps {
  id: string;
  fleetId: string;
  plate: string;
  type: VehicleType;
  brand: string;
  model: string;
  year: number;
  status: VehicleStatus;
  mileageKm: number;
  /** Expiration date of the circulation card (tarjeta de circulación). */
  circulationCardExpiresOn: IsoDate | null;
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
