import type {
  AppUser,
  AttachmentKind,
  Fleet,
  FleetWithStats,
  Maintenance,
  Part,
  PartAttachment,
  PartWithStats,
  StoredFileRef,
  Vehicle,
} from '@/domain';

export * from './errors';

type ServerManaged = 'id' | 'createdAt' | 'updatedAt';

export type CreateFleetInput = Omit<Fleet, ServerManaged>;
export type UpdateFleetInput = Partial<CreateFleetInput>;

/** The circulation card file is managed separately (setCirculationCard / removeCirculationCard). */
export type CreateVehicleInput = Omit<Vehicle, ServerManaged | 'circulationCard'>;
/** fleetId is editable: a vehicle can be moved to another fleet. */
export type UpdateVehicleInput = Partial<CreateVehicleInput>;

export type CreatePartInput = Omit<Part, ServerManaged>;
export type UpdatePartInput = Partial<Omit<CreatePartInput, 'vehicleId'>>;

export interface UpdatePartAttachmentInput {
  kind: AttachmentKind;
}

export type CreateMaintenanceInput = Omit<Maintenance, ServerManaged>;
export type UpdateMaintenanceInput = Partial<Omit<CreateMaintenanceInput, 'vehicleId'>>;

export interface SignInInput {
  email: string;
  password: string;
}

/** Progress callback: fraction from 0 to 1. */
export type ProgressCallback = (fraction: number) => void;

export interface UploadOptions {
  onProgress?: ProgressCallback;
}

/** A file to upload. `File` satisfies it; a Blob plus a name works too. */
export interface UploadFile {
  name: string;
  type: string;
  size: number;
  slice(start?: number, end?: number): Blob;
}

export interface AuthService {
  getCurrentUser(): Promise<AppUser | null>;
  signIn(input: SignInInput): Promise<AppUser>;
  signOut(): Promise<void>;
}

export interface FileStorage {
  put(file: UploadFile, options?: UploadOptions): Promise<StoredFileRef>;
  /** Returns the file contents, or null if it does not exist. */
  get(id: string): Promise<Blob | null>;
  /** Removing a missing file is not an error. */
  remove(id: string): Promise<void>;
}

export interface FleetRepository {
  list(): Promise<Fleet[]>;
  /** Fleets with their real vehicle count. */
  listWithStats(): Promise<FleetWithStats[]>;
  getById(id: string): Promise<Fleet | null>;
  create(input: CreateFleetInput): Promise<Fleet>;
  update(id: string, input: UpdateFleetInput): Promise<Fleet>;
  /** Throws FleetHasVehiclesError if the fleet still has vehicles. */
  remove(id: string): Promise<void>;
}

export interface VehicleRepository {
  listByFleet(fleetId: string): Promise<Vehicle[]>;
  listAll(): Promise<Vehicle[]>;
  getById(id: string): Promise<Vehicle | null>;
  isPlateTaken(plate: string, excludeVehicleId?: string): Promise<boolean>;
  isInternalCodeTaken(internalCode: string, excludeVehicleId?: string): Promise<boolean>;
  /** Throws DuplicateValueError if plate or internal code already exist. */
  create(input: CreateVehicleInput): Promise<Vehicle>;
  /** Throws DuplicateValueError if plate or internal code already exist. */
  update(id: string, input: UpdateVehicleInput): Promise<Vehicle>;
  /** Also deletes its parts, maintenances and circulation card file. */
  remove(id: string): Promise<void>;
  /** Uploads the circulation card and deletes the previous file, if any. */
  setCirculationCard(id: string, file: UploadFile, options?: UploadOptions): Promise<Vehicle>;
  /** Deletes the circulation card file and clears the reference. */
  removeCirculationCard(id: string): Promise<Vehicle>;
}

export interface PartRepository {
  /** Parts of a vehicle with their attachment count. */
  listByVehicle(vehicleId: string): Promise<PartWithStats[]>;
  getById(id: string): Promise<Part | null>;
  create(input: CreatePartInput): Promise<Part>;
  update(id: string, input: UpdatePartInput): Promise<Part>;
  /** Also deletes its attachments and their files. */
  remove(id: string): Promise<void>;
  listAttachments(partId: string): Promise<PartAttachment[]>;
  /**
   * Uploads the file, then records the attachment. If the upload fails nothing is recorded,
   * and the part itself is untouched (so the caller can retry).
   */
  addAttachment(
    partId: string,
    file: UploadFile,
    kind: AttachmentKind,
    options?: UploadOptions,
  ): Promise<PartAttachment>;
  updateAttachment(id: string, input: UpdatePartAttachmentInput): Promise<PartAttachment>;
  /** Deletes the attachment and its file. */
  removeAttachment(id: string): Promise<void>;
}

export interface MaintenanceRepository {
  listByVehicle(vehicleId: string): Promise<Maintenance[]>;
  getById(id: string): Promise<Maintenance | null>;
  create(input: CreateMaintenanceInput): Promise<Maintenance>;
  update(id: string, input: UpdateMaintenanceInput): Promise<Maintenance>;
  remove(id: string): Promise<void>;
}

/** Demo-only controls. Present only in mock mode. */
export interface DemoControls {
  /** Restores data and files to the original seed. Does not sign the user out. */
  reset(): Promise<void>;
}

/** Everything the UI may use. Screens get this through hooks, never a concrete implementation. */
export interface DataServices {
  auth: AuthService;
  files: FileStorage;
  fleets: FleetRepository;
  vehicles: VehicleRepository;
  parts: PartRepository;
  maintenances: MaintenanceRepository;
  demo?: DemoControls;
}
