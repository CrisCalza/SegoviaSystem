import type {
  AppUser,
  Employee,
  EmployeeRole,
  MaintenanceType,
  PartCategory,
  UnitOfMeasure,
  VehicleDriverAssignment,
  VehicleModel,
  VehicleModelWithStats,
  InternalRole,
  ManagedUser,
  UserRole,
  IsoDate,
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

/**
 * Files are managed separately (circulation card, photos and plate image methods). Brand and
 * model come from the vehicle model (modelId).
 */
export type CreateVehicleInput = Omit<
  Vehicle,
  ServerManaged | 'circulationCard' | 'photos' | 'plateImage' | 'brand' | 'model'
>;
/** fleetId is editable: a vehicle can be moved to another fleet. */
export type UpdateVehicleInput = Partial<CreateVehicleInput>;

export type CreatePartInput = Omit<Part, ServerManaged>;
export type UpdatePartInput = Partial<Omit<CreatePartInput, 'vehicleId'>>;

export interface UpdatePartAttachmentInput {
  kind: AttachmentKind;
}

/** What can be set when scheduling. Status starts as "scheduled"; seriesId is assigned. */
export type CreateMaintenanceInput = Pick<
  Maintenance,
  'vehicleId' | 'title' | 'description' | 'scheduledOn' | 'recurrence' | 'notes'
>;
/** Only scheduled maintenances can be edited. */
export type UpdateMaintenanceInput = Partial<Omit<CreateMaintenanceInput, 'vehicleId'>>;

export interface CompleteMaintenanceInput {
  completedOn: IsoDate;
  mileageKm: number | null;
  costUsd: number | null;
  completionNotes: string | null;
}

export interface CompleteMaintenanceOptions {
  /**
   * Date of the next occurrence, computed by the caller from the recurrence rule
   * (features/maintenances/dates.ts). Ignored when the maintenance does not repeat.
   */
  nextScheduledOn: IsoDate | null;
}

export interface CompleteMaintenanceResult {
  maintenance: Maintenance;
  /** Next occurrence created for a repeating maintenance. */
  next: Maintenance | null;
  /** Set when the reported mileage was higher than the vehicle's odometer. */
  odometer: { previousKm: number; newKm: number } | null;
}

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

export interface DemoAccount {
  email: string;
  role: UserRole;
  isActive: boolean;
}

export interface AuthService {
  /**
   * The signed-in user with their capabilities, or null. A session whose account can no longer
   * use the web app (deactivated, reserved role) is closed and null is returned.
   */
  getCurrentUser(): Promise<AppUser | null>;
  /** Throws InvalidCredentialsError, EmailNotConfirmedError, AuthNetworkError or AccessDeniedError. */
  signIn(input: SignInInput): Promise<AppUser>;
  signOut(): Promise<void>;
  /** Called when the session ends without signOut() (expired, or closed in another tab). */
  onSessionEnd(listener: () => void): () => void;
  /** Sample accounts to show on the login screen (demo auth only). */
  readonly demoAccounts?: readonly DemoAccount[];
  /** Their shared password (demo auth only). */
  readonly demoPassword?: string;
}

/** User management (Usuarios screen). Needs users.manage. */
export interface UserRepository {
  list(): Promise<ManagedUser[]>;
  /** Throws InvalidRoleError, LastAdminError, NotFoundError or ForbiddenError. */
  assignRole(userId: string, role: InternalRole): Promise<void>;
  /** Throws LastAdminError, NotFoundError or ForbiddenError. */
  setActive(userId: string, active: boolean): Promise<void>;
}

export interface FileStorage {
  put(file: UploadFile, options?: UploadOptions): Promise<StoredFileRef>;
  /** Returns the file contents, or null if it does not exist. */
  get(id: string): Promise<Blob | null>;
  /** Removing a missing file is not an error. */
  remove(id: string): Promise<void>;
  /**
   * A URL to show the file (img src, preview), or null if it does not exist. Supabase: a signed
   * URL valid for one hour, requested in batches; demo: an object URL kept until the file is
   * removed. Callers cache it for less than its lifetime (features/files/api.ts).
   */
  getUrl(id: string): Promise<string | null>;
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
  /**
   * Moves several vehicles to another fleet at once ("Trasladar a otra flota"), all or none.
   * Same capability as editing a vehicle.
   */
  moveToFleet(vehicleIds: string[], fleetId: string): Promise<void>;
  listByFleet(fleetId: string): Promise<Vehicle[]>;
  listAll(): Promise<Vehicle[]>;
  getById(id: string): Promise<Vehicle | null>;
  isPlateTaken(plate: string, excludeVehicleId?: string): Promise<boolean>;
  isInternalCodeTaken(internalCode: string, excludeVehicleId?: string): Promise<boolean>;
  /** Throws DuplicateValueError if plate or internal code already exist. */
  create(input: CreateVehicleInput): Promise<Vehicle>;
  /** Throws DuplicateValueError if plate or internal code already exist. */
  update(id: string, input: UpdateVehicleInput): Promise<Vehicle>;
  /**
   * Also deletes its parts (with their attachment files), maintenances and every vehicle file:
   * circulation card, truck photos and plate image.
   */
  remove(id: string): Promise<void>;
  /** Uploads the circulation card and deletes the previous file, if any. */
  setCirculationCard(id: string, file: UploadFile, options?: UploadOptions): Promise<Vehicle>;
  /** Deletes the circulation card file and clears the reference. */
  removeCirculationCard(id: string): Promise<Vehicle>;
  /**
   * Uploads a truck photo. The first photo becomes the primary one.
   * Throws PhotoLimitError when the vehicle already has MAX_VEHICLE_PHOTOS photos.
   */
  addPhoto(id: string, file: UploadFile, options?: UploadOptions): Promise<Vehicle>;
  /** Deletes the photo and its file. If it was the primary one, the oldest remaining becomes primary. */
  removePhoto(id: string, photoId: string): Promise<Vehicle>;
  setPrimaryPhoto(id: string, photoId: string): Promise<Vehicle>;
  /** Uploads the plate image and deletes the previous file, if any. */
  setPlateImage(id: string, file: UploadFile, options?: UploadOptions): Promise<Vehicle>;
  /** Deletes the plate image file and clears the reference. */
  removePlateImage(id: string): Promise<Vehicle>;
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
  /** Every maintenance of a vehicle (scheduled, done and cancelled). */
  listByVehicle(vehicleId: string): Promise<Maintenance[]>;
  /** All scheduled maintenances, for fleet and vehicle alerts. */
  listScheduled(): Promise<Maintenance[]>;
  getById(id: string): Promise<Maintenance | null>;
  create(input: CreateMaintenanceInput): Promise<Maintenance>;
  /** Throws MaintenanceNotScheduledError unless it is scheduled. */
  update(id: string, input: UpdateMaintenanceInput): Promise<Maintenance>;
  /**
   * Atomically: marks it as done, creates the next occurrence (repeating maintenances) and raises
   * the vehicle's odometer when the reported mileage is higher. Only for scheduled ones.
   */
  complete(
    id: string,
    input: CompleteMaintenanceInput,
    options: CompleteMaintenanceOptions,
  ): Promise<CompleteMaintenanceResult>;
  /** Cancels a scheduled maintenance. It ends the series: no next occurrence is created. */
  cancel(id: string): Promise<Maintenance>;
  remove(id: string): Promise<void>;
}

/** The role is read-only (employee_roles); roleCode is filled when reading. */
export type CreateEmployeeInput = Omit<Employee, ServerManaged | 'roleCode' | 'profileId'>;
/** The account link has its own method (users.manage). */
export type UpdateEmployeeInput = Partial<CreateEmployeeInput>;

/** Employees (Empleados screen). Writes need employees.manage; the account link users.manage. */
export interface EmployeeRepository {
  listRoles(): Promise<EmployeeRole[]>;
  list(): Promise<Employee[]>;
  getById(id: string): Promise<Employee | null>;
  /** Throws RuleError supervisor_cycle or NotFoundError (role, supervisor). */
  create(input: CreateEmployeeInput): Promise<Employee>;
  /** Throws RuleError supervisor_cycle or NotFoundError. */
  update(id: string, input: UpdateEmployeeInput): Promise<Employee>;
  /** Throws RuleError in_use while a driver assignment (or another document) uses it. */
  remove(id: string): Promise<void>;
  /** Links (or unlinks, with null) an app account. Throws RuleError account_taken. */
  linkAccount(id: string, profileId: string | null): Promise<Employee>;
}

/**
 * A catalog of the Catálogos screen. Reading needs data.read; writing catalogs.manage.
 * create / update throw RuleError duplicate (same name ignoring case); remove throws
 * RuleError in_use while something references the row.
 */
export interface CatalogRepository<Item, Input, ListItem = Item> {
  list(): Promise<ListItem[]>;
  create(input: Input): Promise<Item>;
  update(id: string, input: Partial<Input>): Promise<Item>;
  remove(id: string): Promise<void>;
}

export type VehicleModelInput = Omit<VehicleModel, ServerManaged>;
export type PartCategoryInput = Omit<PartCategory, ServerManaged>;
export type UnitOfMeasureInput = Omit<UnitOfMeasure, ServerManaged>;
export type MaintenanceTypeInput = Omit<MaintenanceType, ServerManaged>;

export interface CatalogRepositories {
  vehicleModels: CatalogRepository<VehicleModel, VehicleModelInput, VehicleModelWithStats>;
  partCategories: CatalogRepository<PartCategory, PartCategoryInput>;
  units: CatalogRepository<UnitOfMeasure, UnitOfMeasureInput>;
  maintenanceTypes: CatalogRepository<MaintenanceType, MaintenanceTypeInput>;
}

/** Driver assignments (process 6). Changes only through assign / end (vehicles.edit). */
export interface VehicleDriverRepository {
  /** Every assignment of a vehicle, newest first. */
  listByVehicle(vehicleId: string): Promise<VehicleDriverAssignment[]>;
  /** Current assignments (without assignedTo) of an employee. */
  listCurrentByEmployee(employeeId: string): Promise<VehicleDriverAssignment[]>;
  /**
   * assign_vehicle_driver: closes the current assignment the day before and opens the new one.
   * Throws RuleError invalid_driver, vehicle_out_of_service, invalid_date or already_assigned.
   */
  assign(
    vehicleId: string,
    employeeId: string,
    assignedFrom: IsoDate,
  ): Promise<VehicleDriverAssignment>;
  /** end_vehicle_driver: assignedTo = today. Throws RuleError no_active_assignment. */
  end(vehicleId: string): Promise<VehicleDriverAssignment>;
}

/** Sample vehicles loaded by seed.sql (is_demo). Supabase mode only; needs demo.delete. */
export interface SampleVehicleControls {
  /** demo_vehicle_count() */
  count(): Promise<number>;
  /** delete_demo_vehicles(): deletes them with their cascade; returns how many. */
  removeAll(): Promise<number>;
}

/** Demo-only controls. Present only in mock mode. */
export interface DemoControls {
  /** Restores data and files to the original seed. Does not sign the user out. */
  reset(): Promise<void>;
}

/** Everything the UI may use. Screens get this through hooks, never a concrete implementation. */
export interface DataServices {
  /** Where the data lives: demo data in the browser, or Supabase. */
  mode: 'mock' | 'supabase';
  auth: AuthService;
  users: UserRepository;
  files: FileStorage;
  fleets: FleetRepository;
  vehicles: VehicleRepository;
  parts: PartRepository;
  maintenances: MaintenanceRepository;
  employees: EmployeeRepository;
  catalogs: CatalogRepositories;
  vehicleDrivers: VehicleDriverRepository;
  demo?: DemoControls;
  sampleVehicles?: SampleVehicleControls;
}
