import type {
  AppUser,
  Fleet,
  Maintenance,
  Part,
  PartAttachment,
  Vehicle,
} from '@/domain';

type ServerManaged = 'id' | 'createdAt' | 'updatedAt';

export type CreateFleetInput = Omit<Fleet, ServerManaged>;
export type UpdateFleetInput = Partial<CreateFleetInput>;

export type CreateVehicleInput = Omit<Vehicle, ServerManaged>;
export type UpdateVehicleInput = Partial<Omit<CreateVehicleInput, 'fleetId'>>;

export type CreatePartInput = Omit<Part, ServerManaged>;
export type UpdatePartInput = Partial<Omit<CreatePartInput, 'vehicleId'>>;

export type CreatePartAttachmentInput = Omit<PartAttachment, 'id' | 'createdAt'>;

export type CreateMaintenanceInput = Omit<Maintenance, ServerManaged>;
export type UpdateMaintenanceInput = Partial<Omit<CreateMaintenanceInput, 'vehicleId'>>;

export interface SignInInput {
  email: string;
  password: string;
}

export interface AuthService {
  getCurrentUser(): Promise<AppUser | null>;
  signIn(input: SignInInput): Promise<AppUser>;
  signOut(): Promise<void>;
}

export interface FleetRepository {
  list(): Promise<Fleet[]>;
  getById(id: string): Promise<Fleet | null>;
  create(input: CreateFleetInput): Promise<Fleet>;
  update(id: string, input: UpdateFleetInput): Promise<Fleet>;
  remove(id: string): Promise<void>;
}

export interface VehicleRepository {
  listByFleet(fleetId: string): Promise<Vehicle[]>;
  getById(id: string): Promise<Vehicle | null>;
  create(input: CreateVehicleInput): Promise<Vehicle>;
  update(id: string, input: UpdateVehicleInput): Promise<Vehicle>;
  remove(id: string): Promise<void>;
}

export interface PartRepository {
  listByVehicle(vehicleId: string): Promise<Part[]>;
  getById(id: string): Promise<Part | null>;
  create(input: CreatePartInput): Promise<Part>;
  update(id: string, input: UpdatePartInput): Promise<Part>;
  remove(id: string): Promise<void>;
  listAttachments(partId: string): Promise<PartAttachment[]>;
  addAttachment(input: CreatePartAttachmentInput): Promise<PartAttachment>;
  removeAttachment(id: string): Promise<void>;
}

export interface MaintenanceRepository {
  listByVehicle(vehicleId: string): Promise<Maintenance[]>;
  getById(id: string): Promise<Maintenance | null>;
  create(input: CreateMaintenanceInput): Promise<Maintenance>;
  update(id: string, input: UpdateMaintenanceInput): Promise<Maintenance>;
  remove(id: string): Promise<void>;
}

/** Everything the UI may use. Screens get this through hooks, never a concrete implementation. */
export interface DataServices {
  auth: AuthService;
  fleets: FleetRepository;
  vehicles: VehicleRepository;
  parts: PartRepository;
  maintenances: MaintenanceRepository;
}

export class NotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`${entity} not found: ${id}`);
    this.name = 'NotFoundError';
  }
}
