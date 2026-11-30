import type {
  CompatiblePart,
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
  Fleet,
  FleetWithStats,
  Maintenance,
  Part,
  PartCompatibility,
  PartFile,
  PartFileKind,
  PurchaseFileKind,
  PurchaseOrder,
  PurchaseOrderFile,
  PurchaseOrderItem,
  PurchaseOrderTotal,
  InventoryMovement,
  InventoryStock,
  ApproveDiagnosisResult,
  Diagnosis,
  DiagnosisItem,
  VehiclePartHistoryRow,
  WorkOrder,
  WorkOrderItem,
  WorkOrderTotal,
  AuditEntry,
  MaintenanceTypePart,
  PartLastPrice,
  Salesperson,
  SalespersonAssignment,
  StoredFileRef,
  Supplier,
  SupplierBranch,
  SupplierPart,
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
export type UpdatePartInput = Partial<CreatePartInput>;

export type CreateSupplierInput = Omit<Supplier, ServerManaged>;
export type UpdateSupplierInput = Partial<CreateSupplierInput>;
export type CreateSupplierBranchInput = Omit<SupplierBranch, ServerManaged>;
export type UpdateSupplierBranchInput = Partial<Omit<CreateSupplierBranchInput, 'supplierId'>>;
/** A new salesperson starts in a branch (their first assignment, process 8). */
export type CreateSalespersonInput = Omit<Salesperson, ServerManaged | 'isActive'> & {
  branchId: string;
  assignedFrom: IsoDate;
};
export type UpdateSalespersonInput = Partial<Omit<Salesperson, ServerManaged>>;
export type SupplierPartInput = Omit<SupplierPart, 'createdAt' | 'updatedAt'>;

/** A new order starts as a draft; number, state, dates and invoice are set by the process. */
export type CreatePurchaseOrderInput = Pick<
  PurchaseOrder,
  'supplierId' | 'buyerId' | 'vehicleId' | 'maintenanceId' | 'notes'
>;
/** Only a draft is edited. */
export type UpdatePurchaseOrderInput = Partial<CreatePurchaseOrderInput>;
export type CreatePurchaseItemInput = Pick<
  PurchaseOrderItem,
  'purchaseOrderId' | 'partId' | 'quantity' | 'unitPrice'
>;
export type UpdatePurchaseItemInput = Partial<Pick<PurchaseOrderItem, 'quantity' | 'unitPrice'>>;

/** A new diagnosis starts open. */
export type CreateDiagnosisInput = Pick<
  Diagnosis,
  'vehicleId' | 'reportedBy' | 'diagnosedOn' | 'mileageKm' | 'findings' | 'notes'
>;
/** Only an open diagnosis is edited. */
export type UpdateDiagnosisInput = Partial<CreateDiagnosisInput>;
/** A manual work order starts open, without origin. */
export type CreateWorkOrderInput = Pick<
  WorkOrder,
  'vehicleId' | 'mechanicId' | 'description' | 'notes'
>;
export type UpdateWorkOrderInput = Partial<Pick<WorkOrder, 'mechanicId' | 'description' | 'notes'>>;
/** Without unitCost, the last received purchase price of the part (or 0). */
export type CreateWorkItemInput = Pick<WorkOrderItem, 'workOrderId' | 'partId' | 'quantity'> & {
  unitCost?: number;
};
export type UpdateWorkItemInput = Partial<Pick<WorkOrderItem, 'quantity' | 'unitCost'>>;

/** What can be set when scheduling. Status starts as "scheduled"; seriesId is assigned. */
export type CreateMaintenanceInput = Pick<
  Maintenance,
  'vehicleId' | 'title' | 'description' | 'scheduledOn' | 'recurrence' | 'notes'
> & { maintenanceTypeId?: string | null };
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
  slice(start?: number, end?: number, contentType?: string): Blob;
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
   * Also deletes its maintenances, driver assignments and every vehicle file: circulation card,
   * truck photos and plate image.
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

/**
 * Parts catalog (phase B). Reading: data.read; create parts.create; edit parts.edit; delete
 * parts.delete (refused with RuleError in_use while purchases, movements or work orders use it:
 * deactivate it instead). Files: add and change kind with files.upload, remove with files.delete.
 */
export interface PartRepository {
  list(): Promise<Part[]>;
  getById(id: string): Promise<Part | null>;
  /** Compares the normalized code (upper case, single spaces). */
  isCodeTaken(internalCode: string, excludePartId?: string): Promise<boolean>;
  /** Throws RuleError duplicate when the internal code exists. */
  create(input: CreatePartInput): Promise<Part>;
  update(id: string, input: UpdatePartInput): Promise<Part>;
  remove(id: string): Promise<void>;
  listFiles(partId: string): Promise<PartFile[]>;
  /** Uploads to parts/{part_id}/..., then records it; a failed record removes the upload. */
  addFile(
    partId: string,
    file: UploadFile,
    kind: PartFileKind,
    options?: UploadOptions,
  ): Promise<PartFile>;
  setFileKind(fileId: string, kind: PartFileKind): Promise<PartFile>;
  removeFile(fileId: string): Promise<void>;
  /** Compatible vehicle models of a part. */
  listCompatibility(partId: string): Promise<PartCompatibility[]>;
  /** Every compatibility row (catalog counts, filters). */
  listAllCompatibility(): Promise<PartCompatibility[]>;
  /** Adds the model, or changes its years when it is already there. */
  setCompatibility(input: PartCompatibility): Promise<PartCompatibility>;
  removeCompatibility(partId: string, vehicleModelId: string): Promise<void>;
  /**
   * Ficha → Compatibles: the active parts compatible with the vehicle (its model and year, rule
   * in domain/compatibility.ts) with stock, minimum and lowest list price. Grouped reads, never
   * one query per part. Throws NotFoundError when the vehicle does not exist.
   */
  listCompatibleForVehicle(vehicleId: string): Promise<CompatiblePart[]>;
  /**
   * Adds several parts to one model with the same years, in one batch; rows that already exist
   * are skipped (their years do not change). RuleError invalid_value (no parts, bad years),
   * NotFoundError (model or part).
   */
  addCompatibilityBatch(input: AddCompatibilityBatchInput): Promise<AddCompatibilityBatchResult>;
}

export interface AddCompatibilityBatchInput {
  vehicleModelId: string;
  partIds: string[];
  /** Both null = every year. */
  yearFrom: number | null;
  yearTo: number | null;
}

export interface AddCompatibilityBatchResult {
  added: number;
  /** Already compatible with the model (left as they were). */
  skipped: number;
}

/**
 * Suppliers, branches, salespeople and the parts each supplier sells (process 8). Reading:
 * data.read; every write: suppliers.manage. A salesperson's branch changes only through
 * move (move_salesperson): RuleError invalid_salesperson, invalid_branch, already_in_branch or
 * invalid_date.
 */
export interface SupplierRepository {
  list(): Promise<Supplier[]>;
  getById(id: string): Promise<Supplier | null>;
  /** Throws RuleError duplicate (same name ignoring case). */
  create(input: CreateSupplierInput): Promise<Supplier>;
  update(id: string, input: UpdateSupplierInput): Promise<Supplier>;
  /** Throws RuleError in_use while a purchase order uses it. */
  remove(id: string): Promise<void>;

  listBranches(): Promise<SupplierBranch[]>;
  /** Throws RuleError duplicate (same name in the same supplier). */
  createBranch(input: CreateSupplierBranchInput): Promise<SupplierBranch>;
  updateBranch(id: string, input: UpdateSupplierBranchInput): Promise<SupplierBranch>;
  /** Throws RuleError in_use while a salesperson assignment points to it. */
  removeBranch(id: string): Promise<void>;

  listSalespeople(): Promise<Salesperson[]>;
  /** Creates the salesperson with their first assignment. */
  createSalesperson(input: CreateSalespersonInput): Promise<Salesperson>;
  /** Deactivating ends the current assignment today. */
  updateSalesperson(id: string, input: UpdateSalespersonInput): Promise<Salesperson>;
  /** Every assignment, newest first (all salespeople, or one). */
  listAssignments(salespersonId?: string): Promise<SalespersonAssignment[]>;
  /** move_salesperson: closes the current assignment the day before and opens the new one. */
  moveSalesperson(
    salespersonId: string,
    branchId: string,
    assignedFrom: IsoDate,
  ): Promise<SalespersonAssignment>;

  /** Parts sold by suppliers (filter by supplier or by part). */
  listSupplierParts(filter?: { supplierId?: string; partId?: string }): Promise<SupplierPart[]>;
  /** Adds the part to the supplier, or updates its code, price and lead time. */
  setSupplierPart(input: SupplierPartInput): Promise<SupplierPart>;
  removeSupplierPart(supplierId: string, partId: string): Promise<void>;
}

/**
 * Purchase orders (process 3). Read: data.read. Create purchases.create; edit a draft, its items
 * and send it: purchases.edit; receive (receive_purchase_order): purchases.receive; cancel:
 * purchases.cancel; delete a draft or cancelled one: purchases.delete. Errors (RuleError):
 * order_not_editable, ordered_on_required, order_without_items, cancel_reason_required,
 * order_not_sent, invoice_number_required, duplicate_invoice, use_function.
 */
export interface PurchaseRepository {
  list(): Promise<PurchaseOrder[]>;
  getById(id: string): Promise<PurchaseOrder | null>;
  /** Totals of every order (view purchase_order_totals). */
  listTotals(): Promise<PurchaseOrderTotal[]>;
  create(input: CreatePurchaseOrderInput): Promise<PurchaseOrder>;
  update(id: string, input: UpdatePurchaseOrderInput): Promise<PurchaseOrder>;
  /** draft -> sent, with the date it was ordered. */
  send(id: string, orderedOn: IsoDate): Promise<PurchaseOrder>;
  /** draft or sent -> cancelled; the reason is added to the notes. */
  cancel(id: string, reason: string): Promise<PurchaseOrder>;
  remove(id: string): Promise<void>;
  /** receive_purchase_order: one inventory entry per item. Returns how many. */
  receive(id: string, invoiceNumber: string, invoiceDate: IsoDate | null): Promise<number>;
  /** Items of one order, or of every order (history by part). */
  listItems(purchaseOrderId?: string): Promise<PurchaseOrderItem[]>;
  addItem(input: CreatePurchaseItemInput): Promise<PurchaseOrderItem>;
  updateItem(id: string, input: UpdatePurchaseItemInput): Promise<PurchaseOrderItem>;
  removeItem(id: string): Promise<void>;
  listFiles(purchaseOrderId: string): Promise<PurchaseOrderFile[]>;
  /** Uploads to purchases/{order_id}/..., then records it (removes the upload if that fails). */
  addFile(
    purchaseOrderId: string,
    file: UploadFile,
    kind: PurchaseFileKind,
    options?: UploadOptions,
  ): Promise<PurchaseOrderFile>;
  removeFile(fileId: string): Promise<void>;
}

/**
 * Inventory (process 5): the ledger is append-only and the stock is the sum of its movements.
 * Read: data.read. adjust (adjust_inventory): inventory.adjust; errors invalid_part,
 * invalid_quantity, reason_required, negative_stock.
 */
export interface InventoryRepository {
  listStock(): Promise<InventoryStock[]>;
  /** Newest first; every part, or one. */
  listMovements(partId?: string): Promise<InventoryMovement[]>;
  lastPurchasePrices(): Promise<PartLastPrice[]>;
  adjust(partId: string, quantityDelta: number, reason: string): Promise<InventoryMovement>;
}

/**
 * Diagnoses (process 1). Read: data.read. Create diagnoses.create; edit an open one and its
 * items: diagnoses.edit; approve (approve_diagnosis) and reject: diagnoses.approve; delete an
 * open or rejected one: diagnoses.delete. Errors (RuleError): diagnosis_not_open,
 * diagnosis_without_items, invalid_mechanic, vehicle_out_of_service, reject_reason_required,
 * diagnosis_not_editable, invalid_part, use_function.
 */
export interface DiagnosisRepository {
  list(): Promise<Diagnosis[]>;
  getById(id: string): Promise<Diagnosis | null>;
  create(input: CreateDiagnosisInput): Promise<Diagnosis>;
  update(id: string, input: UpdateDiagnosisInput): Promise<Diagnosis>;
  /** open -> rejected; the reason (5+ characters) is added to the notes. */
  reject(id: string, reason: string): Promise<Diagnosis>;
  remove(id: string): Promise<void>;
  listItems(diagnosisId?: string): Promise<DiagnosisItem[]>;
  /** Adds the part or changes its quantity (only while open, only active parts). */
  setItem(diagnosisId: string, partId: string, quantity: number): Promise<DiagnosisItem>;
  removeItem(diagnosisId: string, partId: string): Promise<void>;
  /** approve_diagnosis: the work order and the draft purchases of shortages, all or nothing. */
  approve(id: string, mechanicId: string): Promise<ApproveDiagnosisResult>;
}

/**
 * Work orders (process 4). Read: data.read. Create by hand: workorders.create; edit, start and
 * edit items: workorders.edit; close (close_work_order): workorders.close; cancel:
 * workorders.cancel; delete an open or cancelled one: workorders.delete. Errors (RuleError):
 * order_not_editable, order_not_open, invalid_mileage, insufficient_stock (detail: JSON list of
 * {part_id, missing}), invalid_mechanic, invalid_status_change, use_function.
 */
export interface WorkOrderRepository {
  list(): Promise<WorkOrder[]>;
  getById(id: string): Promise<WorkOrder | null>;
  listTotals(): Promise<WorkOrderTotal[]>;
  create(input: CreateWorkOrderInput): Promise<WorkOrder>;
  update(id: string, input: UpdateWorkOrderInput): Promise<WorkOrder>;
  /** open -> in_progress. */
  start(id: string): Promise<WorkOrder>;
  /** open or in_progress -> cancelled; a reason, when given, is added to the notes. */
  cancel(id: string, reason: string): Promise<WorkOrder>;
  remove(id: string): Promise<void>;
  /** close_work_order: exits, odometer and origin (diagnosis or maintenance), all or nothing. */
  close(id: string, mileageKm: number, notes: string | null): Promise<void>;
  listItems(workOrderId?: string): Promise<WorkOrderItem[]>;
  addItem(input: CreateWorkItemInput): Promise<WorkOrderItem>;
  updateItem(id: string, input: UpdateWorkItemInput): Promise<WorkOrderItem>;
  removeItem(id: string): Promise<void>;
  /** Parts used in the closed work orders of a vehicle (view vehicle_part_history). */
  partHistory(vehicleId: string): Promise<VehiclePartHistoryRow[]>;
  /**
   * create_work_order_for_maintenance (process 2, workorders.create): the order of a scheduled
   * maintenance with its suggested parts and the draft purchases of shortages. Errors:
   * maintenance_not_scheduled, maintenance_already_has_order, invalid_mechanic,
   * vehicle_out_of_service.
   */
  createForMaintenance(maintenanceId: string, mechanicId: string): Promise<ApproveDiagnosisResult>;
}

/** Suggested parts of maintenance types (process 2). Read: data.read; write: catalogs.manage. */
export interface MaintenanceTypePartRepository {
  list(maintenanceTypeId?: string): Promise<MaintenanceTypePart[]>;
  /** Adds the part to the type or changes its quantity (only active parts). */
  set(maintenanceTypeId: string, partId: string, quantity: number): Promise<MaintenanceTypePart>;
  remove(maintenanceTypeId: string, partId: string): Promise<void>;
}

/** The audit log, newest first (audit.read). Filled by the database, never written by the app. */
export interface AuditRepository {
  list(filter?: { tableName?: string; recordId?: string }): Promise<AuditEntry[]>;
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
  suppliers: SupplierRepository;
  purchases: PurchaseRepository;
  inventory: InventoryRepository;
  diagnoses: DiagnosisRepository;
  workOrders: WorkOrderRepository;
  maintenanceTypeParts: MaintenanceTypePartRepository;
  audit: AuditRepository;
  maintenances: MaintenanceRepository;
  employees: EmployeeRepository;
  catalogs: CatalogRepositories;
  vehicleDrivers: VehicleDriverRepository;
  demo?: DemoControls;
  sampleVehicles?: SampleVehicleControls;
}
