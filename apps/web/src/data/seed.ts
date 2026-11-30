import type {
  Employee,
  EmployeeRole,
  EmployeeRoleCode,
  Fleet,
  FuelType,
  Maintenance,
  MaintenanceRecurrence,
  MaintenanceType,
  Part,
  PartCategory,
  PartCompatibility,
  PartFile,
  Salesperson,
  SalespersonAssignment,
  Supplier,
  SupplierBranch,
  SupplierPart,
  InventoryMovement,
  Diagnosis,
  DiagnosisItem,
  WorkOrder,
  WorkOrderItem,
  AuditEntry,
  MaintenanceTypePart,
  PurchaseOrder,
  PurchaseOrderFile,
  PurchaseOrderItem,
  UnitOfMeasure,
  Vehicle,
  VehicleDriverAssignment,
  VehicleModel,
  VehicleStatus,
  VehicleType,
} from '@/domain';
import { addMonths } from '@/features/maintenances/dates';
import { addDays as addDaysIso, todayIso } from '@/lib/calendar';
import {
  makeCatalogParts,
  makePartCompatibility,
  makePartFiles,
  makeSalespeople,
  makeSalespersonAssignments,
  makeSupplierBranches,
  makeSupplierParts,
  makeSuppliers,
} from './seed-parts';
import { makePurchases } from './seed-purchases';
import { makeWorkshop } from './seed-workshop';

/** A stored vehicle: brand and model live in vehicleModels (joined when reading). */
export type VehicleRow = Omit<Vehicle, 'brand' | 'model'>;
/** A stored employee: the role code lives in employeeRoles (joined when reading). */
export type EmployeeRow = Omit<Employee, 'roleCode'>;

/**
 * Fictitious sample data for mock mode. Owners, people, plates, codes and VINs are invented: no
 * real data. Generated deterministically so tests and screenshots are stable.
 */
export interface SeedData {
  fleets: Fleet[];
  vehicleModels: VehicleModel[];
  vehicles: VehicleRow[];
  employeeRoles: EmployeeRole[];
  employees: EmployeeRow[];
  vehicleDrivers: VehicleDriverAssignment[];
  partCategories: PartCategory[];
  units: UnitOfMeasure[];
  maintenanceTypes: MaintenanceType[];
  /** Parts catalog (phase B). */
  parts: Part[];
  partFiles: PartFile[];
  partCompatibility: PartCompatibility[];
  suppliers: Supplier[];
  supplierBranches: SupplierBranch[];
  salespeople: Salesperson[];
  salespersonAssignments: SalespersonAssignment[];
  supplierParts: SupplierPart[];
  /** Phase C: purchases and the inventory ledger. */
  purchaseOrders: PurchaseOrder[];
  purchaseOrderItems: PurchaseOrderItem[];
  purchaseOrderFiles: PurchaseOrderFile[];
  inventoryMovements: InventoryMovement[];
  /** Phase D: diagnoses and work orders. */
  diagnoses: Diagnosis[];
  diagnosisItems: DiagnosisItem[];
  workOrders: WorkOrder[];
  workOrderItems: WorkOrderItem[];
  /** Phase E: suggested parts of maintenance types and the audit log. */
  maintenanceTypeParts: MaintenanceTypePart[];
  auditLog: AuditEntry[];
  maintenances: Maintenance[];
}

const T = '2026-01-15T08:00:00.000Z';
const stamp = { createdAt: T, updatedAt: T };

export const SEED_FLEET_IDS = { fleet1: 'fleet-1', fleet2: 'fleet-2' } as const;

interface ModelSpec {
  id: string;
  brand: string;
  model: string;
  type: VehicleType;
  fuelType: FuelType;
}

/** The six sample vehicle models (vehicle_models); every sample vehicle uses one of them. */
export const SEED_MODELS: ModelSpec[] = [
  { id: 'vmodel-1', brand: 'Hino', model: 'Serie 300', type: 'truck', fuelType: 'diesel' },
  { id: 'vmodel-2', brand: 'Isuzu', model: 'NPR', type: 'truck', fuelType: 'diesel' },
  {
    id: 'vmodel-3',
    brand: 'Isuzu',
    model: 'NQR',
    type: 'refrigerated_truck',
    fuelType: 'diesel',
  },
  {
    id: 'vmodel-4',
    brand: 'Freightliner',
    model: 'M2 106',
    type: 'refrigerated_truck',
    fuelType: 'diesel',
  },
  { id: 'vmodel-5', brand: 'Toyota', model: 'Hiace', type: 'van', fuelType: 'gasoline' },
  { id: 'vmodel-6', brand: 'Toyota', model: 'Hilux', type: 'pickup', fuelType: 'diesel' },
];
const MODELS = SEED_MODELS;

const COLORS = ['Blanco', 'Gris plata', 'Azul', 'Rojo', 'Negro', 'Blanco perla', 'Verde'];

/**
 * Mostly available, a couple out of service and 3 in the shop (veh-1-02, veh-1-10 and
 * veh-1-18): in_shop only applies in fleet 1, so the dashboard shows a realistic figure.
 */
const STATUS_CYCLE: VehicleStatus[] = [
  'available',
  'available',
  'in_shop',
  'available',
  'available',
  'out_of_service',
  'available',
  'available',
];

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

function addDays(base: string, days: number): string {
  const d = new Date(`${base}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function makeVehicles(fleetId: string, fleetNumber: number, count: number): VehicleRow[] {
  return Array.from({ length: count }, (_, i) => {
    const n = i + 1;
    const seq = fleetNumber * 7 + i * 5;
    const spec = MODELS[seq % MODELS.length] as ModelSpec;
    const year = 2014 + ((n * 7 + fleetNumber * 3) % 10); // 2014–2023, all years used
    const ageYears = 2026 - year;
    const cycled = STATUS_CYCLE[(i + fleetNumber) % STATUS_CYCLE.length] as VehicleStatus;
    const status: VehicleStatus = cycled === 'in_shop' && fleetNumber !== 1 ? 'available' : cycled;
    const platePrefix = spec.type === 'pickup' ? 'P' : 'C';
    return {
      id: `veh-${fleetNumber}-${pad(n, 2)}`,
      fleetId,
      internalCode: `F${fleetNumber}-${pad(n, 3)}`,
      plate: `${platePrefix}-${fleetNumber}${pad(n * 37 + 100, 5)}`,
      // Fictitious, but valid VIN alphabet (no I, O or Q) so seed vehicles pass form validation.
      vin: `JDEM${fleetNumber}${pad(n * 7919, 12)}`,
      modelId: spec.id,
      year,
      color: COLORS[seq % COLORS.length] ?? null,
      type: spec.type,
      fuelType: spec.fuelType,
      mileageKm: ageYears * 18_500 + ((seq * 1_237) % 9_000),
      status,
      notes:
        status === 'out_of_service' ? 'Pendiente de evaluación de motor (dato de ejemplo).' : null,
      circulationCardExpiresOn: addDays('2026-10-01', (seq * 23) % 420),
      circulationCard: null,
      photos: [],
      plateImage: null,
      ...stamp,
    };
  });
}

const QUARTERLY: MaintenanceRecurrence = { unit: 'months', every: 3 };
const SERVICE_TITLE = 'Servicio trimestral: aceite y filtros';
const SERVICE_DESCRIPTION =
  'Cambio de aceite, filtro de aceite, filtro de aire y revisión general.';

/** Open (scheduled) maintenance per vehicle; null = none. Offsets are days from today. */
interface OpenPlan {
  offset: number;
  title: string;
  recurrence: MaintenanceRecurrence | null;
}

/**
 * Fleet 1: 2 vehicles overdue, 3 due within 15 days, the rest more than 15 days ahead.
 * Fleet 2: everything up to date. Recurring ones come with history (done occurrences).
 */
function openPlanFor(vehicleId: string, index: number): OpenPlan {
  switch (vehicleId) {
    case 'veh-1-02':
      return { offset: -9, title: SERVICE_TITLE, recurrence: QUARTERLY };
    case 'veh-1-05':
      return { offset: -24, title: 'Revisión de frenos', recurrence: null };
    case 'veh-1-01':
      return { offset: 3, title: SERVICE_TITLE, recurrence: QUARTERLY };
    case 'veh-1-03':
      return { offset: 8, title: SERVICE_TITLE, recurrence: QUARTERLY };
    case 'veh-1-07':
      return { offset: 14, title: 'Alineación y balanceo', recurrence: null };
    default:
      // 20–79 days ahead, never inside the 15-day window.
      return { offset: 20 + ((index * 11) % 60), title: SERVICE_TITLE, recurrence: QUARTERLY };
  }
}

function makeMaintenances(vehicles: VehicleRow[], today: string): Maintenance[] {
  const items: Maintenance[] = [];
  const base = {
    maintenanceTypeId: null,
    notes: null,
    completedOn: null,
    mileageKm: null,
    costUsd: null,
    completionNotes: null,
    ...stamp,
  };

  vehicles.forEach((vehicle, index) => {
    const plan = openPlanFor(vehicle.id, index);
    const seriesId = `series-${vehicle.id.slice(4)}`;
    const scheduledOn = addDaysIso(today, plan.offset);
    const isService = plan.title === SERVICE_TITLE;

    // History: each previous occurrence was done 3 months before the next one.
    if (plan.recurrence) {
      const historyCount = index % 3 === 0 ? 2 : 1;
      let nextDate = scheduledOn;
      for (let k = 1; k <= historyCount; k++) {
        const doneOn = addMonths(nextDate, -3);
        items.push({
          ...base,
          id: `mnt-${vehicle.id.slice(4)}-h${k}`,
          vehicleId: vehicle.id,
          seriesId,
          title: plan.title,
          description: isService ? SERVICE_DESCRIPTION : null,
          status: 'completed',
          scheduledOn: doneOn,
          recurrence: plan.recurrence,
          completedOn: doneOn,
          mileageKm: Math.max(0, vehicle.mileageKm - 4_500 * k),
          costUsd: 85 + ((index * 17 + k * 23) % 75),
          completionNotes:
            k === 1 && index % 4 === 0 ? 'Se cambió también el filtro de combustible.' : null,
        });
        nextDate = doneOn;
      }
    }

    items.push({
      ...base,
      id: `mnt-${vehicle.id.slice(4)}-next`,
      vehicleId: vehicle.id,
      seriesId,
      title: plan.title,
      description: isService ? SERVICE_DESCRIPTION : null,
      status: 'scheduled',
      scheduledOn,
      recurrence: plan.recurrence,
      notes: vehicle.id === 'veh-1-02' ? 'Pendiente de cupo en el taller.' : null,
    });
  });

  // A cancelled, non-repeating one for the history view.
  items.push({
    ...base,
    id: 'mnt-1-04-cancelled',
    vehicleId: 'veh-1-04',
    seriesId: 'series-1-04-tires',
    title: 'Cambio de llantas traseras',
    description: null,
    status: 'cancelled',
    scheduledOn: addDaysIso(today, -40),
    recurrence: null,
    notes: 'Se pospuso: las llantas aún tienen vida útil.',
  });

  return items;
}

export const SEED_EMPLOYEE_ROLES: EmployeeRole[] = [
  { id: 'erole-buyer', code: 'buyer', name: 'Comprador' },
  { id: 'erole-mechanic', code: 'mechanic', name: 'Mecánico' },
  { id: 'erole-driver', code: 'driver', name: 'Piloto' },
  { id: 'erole-administrator', code: 'administrator', name: 'Administrador' },
];

interface EmployeeSpec {
  id: string;
  fullName: string;
  role: EmployeeRoleCode;
  supervisorId: string | null;
  isActive?: boolean;
}

/**
 * Fictitious people (no real names or phones): 1 administrator, 2 buyers, 3 mechanics (one leads
 * the other two) and 6 drivers, one of them inactive.
 */
const EMPLOYEES: EmployeeSpec[] = [
  { id: 'emp-01', fullName: 'Andrea Ejemplo Rivas', role: 'administrator', supervisorId: null },
  { id: 'emp-02', fullName: 'Bruno Muestra Castillo', role: 'buyer', supervisorId: 'emp-01' },
  { id: 'emp-03', fullName: 'Carla Demo Henríquez', role: 'buyer', supervisorId: 'emp-01' },
  { id: 'emp-04', fullName: 'Diego Ficticio Aguilar', role: 'mechanic', supervisorId: 'emp-01' },
  { id: 'emp-05', fullName: 'Elena Prueba Mejía', role: 'mechanic', supervisorId: 'emp-04' },
  {
    id: 'emp-06',
    fullName: 'Fernando Ejemplo Portillo',
    role: 'mechanic',
    supervisorId: 'emp-04',
  },
  { id: 'emp-07', fullName: 'Gabriel Muestra Rosales', role: 'driver', supervisorId: 'emp-01' },
  { id: 'emp-08', fullName: 'Héctor Demo Alvarado', role: 'driver', supervisorId: 'emp-01' },
  { id: 'emp-09', fullName: 'Irene Ficticia Marroquín', role: 'driver', supervisorId: 'emp-01' },
  { id: 'emp-10', fullName: 'Jorge Prueba Escobar', role: 'driver', supervisorId: 'emp-01' },
  { id: 'emp-11', fullName: 'Karla Ejemplo Guardado', role: 'driver', supervisorId: 'emp-01' },
  {
    id: 'emp-12',
    fullName: 'Luis Muestra Orellana',
    role: 'driver',
    supervisorId: 'emp-01',
    isActive: false,
  },
];

/** Active drivers with current assignments; emp-12 (inactive) only appears in the history. */
const ACTIVE_DRIVERS = ['emp-07', 'emp-08', 'emp-09', 'emp-10', 'emp-11'];

function makeEmployees(): EmployeeRow[] {
  return EMPLOYEES.map((e, i) => ({
    id: e.id,
    fullName: e.fullName,
    // Fictitious numbers in an obviously fake range.
    phone: `0000-${pad(1001 + i * 7, 4)}`,
    roleId: `erole-${e.role}`,
    supervisorId: e.supervisorId,
    profileId: null,
    isActive: e.isActive ?? true,
    ...stamp,
  }));
}

/**
 * Driver assignments relative to today. Every vehicle in service has a current driver except the
 * last one of each fleet; every third vehicle (and every out-of-service one) also has a closed
 * assignment before it. Out-of-service vehicles keep only their history.
 */
function makeVehicleDrivers(vehicles: VehicleRow[], today: string): VehicleDriverAssignment[] {
  const rows: VehicleDriverAssignment[] = [];
  vehicles.forEach((v, i) => {
    const currentFrom = addDaysIso(today, -(20 + ((i * 13) % 150)));
    if (i % 3 === 0 || v.status === 'out_of_service') {
      const previous =
        i % 2 === 0 ? 'emp-12' : (ACTIVE_DRIVERS[(i + 1) % ACTIVE_DRIVERS.length] as string);
      rows.push({
        id: `vdrv-${v.id.slice(4)}-1`,
        vehicleId: v.id,
        employeeId: previous,
        assignedFrom: addDaysIso(currentFrom, -(200 + i * 3)),
        assignedTo: addDaysIso(currentFrom, -1),
        ...stamp,
      });
    }
    const unassigned = v.id === 'veh-1-19' || v.id === 'veh-2-06';
    if (v.status !== 'out_of_service' && !unassigned) {
      rows.push({
        id: `vdrv-${v.id.slice(4)}-2`,
        vehicleId: v.id,
        employeeId: ACTIVE_DRIVERS[i % ACTIVE_DRIVERS.length] as string,
        assignedFrom: currentFrom,
        assignedTo: null,
        ...stamp,
      });
    }
  });
  return rows;
}

const PART_CATEGORIES = [
  'Filtros',
  'Aceites y lubricantes',
  'Frenos',
  'Llantas',
  'Eléctrico',
  'Suspensión',
  'Refrigeración',
  'Carrocería',
];

const UNITS: Array<[code: string, name: string]> = [
  ['unidad', 'Unidad'],
  ['l', 'Litro'],
  ['gal', 'Galón'],
  ['juego', 'Juego'],
  ['kit', 'Kit'],
  ['m', 'Metro'],
];

const MAINTENANCE_TYPES: Array<[name: string, description: string, months: number | null]> = [
  ['Cambio de aceite', 'Aceite de motor y filtro de aceite.', 3],
  ['Aceite de caja', 'Cambio del aceite de la caja de velocidades.', 12],
  ['Filtro de aire', 'Cambio del filtro de aire del motor.', 6],
  ['Revisión de frenos', 'Pastillas, discos y líquido de frenos.', 6],
];

/** Suggested parts of the sample maintenance types (process 2), by internal code. */
const TYPE_PARTS: Array<[typeId: string, code: string, quantity: number]> = [
  ['mtype-1', 'ACE-MOT-15W40', 2],
  ['mtype-1', 'FIL-ACE-001', 1],
  ['mtype-2', 'ACE-CAJ-80W90', 1],
  ['mtype-3', 'FIL-AIR-001', 1],
  ['mtype-4', 'FRE-PAS-001', 1],
];

function makeMaintenanceTypeParts(parts: Part[]): MaintenanceTypePart[] {
  return TYPE_PARTS.flatMap(([maintenanceTypeId, code, quantity]) => {
    const part = parts.find((p) => p.internalCode === code);
    return part ? [{ maintenanceTypeId, partId: part.id, quantity, ...stamp }] : [];
  });
}

/** The seed vehicles as the app reads them (brand and model joined from vehicleModels). */
export function seedVehicles(seed: Pick<SeedData, 'vehicles' | 'vehicleModels'>): Vehicle[] {
  return seed.vehicles.map((v) => {
    const m = seed.vehicleModels.find((x) => x.id === v.modelId);
    return { ...v, brand: m?.brand ?? '', model: m?.model ?? '' };
  });
}

export function createSeedData(now: Date = new Date()): SeedData {
  const supplierParts = makeSupplierParts(todayIso(now));
  const parts = makeCatalogParts();
  const purchases = makePurchases(todayIso(now), supplierParts, parts);
  const workshop = makeWorkshop(todayIso(now), parts, purchases.inventoryMovements);
  const vehicles = [
    ...makeVehicles(SEED_FLEET_IDS.fleet1, 1, 19),
    ...makeVehicles(SEED_FLEET_IDS.fleet2, 2, 6),
  ];
  return {
    fleets: [
      {
        id: SEED_FLEET_IDS.fleet1,
        name: 'Flota 1',
        ownerName: 'Transportes Ejemplo Uno, S.A. de C.V.',
        description: 'Dueño ficticio (datos de ejemplo)',
        ...stamp,
      },
      {
        id: SEED_FLEET_IDS.fleet2,
        name: 'Flota 2',
        ownerName: 'Logística Demo Dos, S.A. de C.V.',
        description: 'Dueño ficticio (datos de ejemplo)',
        ...stamp,
      },
    ],
    vehicleModels: MODELS.map(({ id, brand, model }) => ({ id, brand, model, ...stamp })),
    vehicles,
    employeeRoles: SEED_EMPLOYEE_ROLES.map((r) => ({ ...r })),
    employees: makeEmployees(),
    vehicleDrivers: makeVehicleDrivers(vehicles, todayIso(now)),
    partCategories: PART_CATEGORIES.map((name, i) => ({ id: `pcat-${i + 1}`, name, ...stamp })),
    units: UNITS.map(([code, name]) => ({ id: `unit-${code}`, code, name, ...stamp })),
    maintenanceTypes: MAINTENANCE_TYPES.map(([name, description, frequencyMonths], i) => ({
      id: `mtype-${i + 1}`,
      name,
      description,
      frequencyMonths,
      isActive: true,
      ...stamp,
    })),
    parts,
    partFiles: makePartFiles(),
    partCompatibility: makePartCompatibility(),
    suppliers: makeSuppliers(),
    supplierBranches: makeSupplierBranches(),
    salespeople: makeSalespeople(),
    salespersonAssignments: makeSalespersonAssignments(todayIso(now)),
    supplierParts,
    ...purchases,
    inventoryMovements: [...purchases.inventoryMovements, ...workshop.workMovements],
    diagnoses: workshop.diagnoses,
    diagnosisItems: workshop.diagnosisItems,
    workOrders: workshop.workOrders,
    workOrderItems: workshop.workOrderItems,
    maintenanceTypeParts: makeMaintenanceTypeParts(parts),
    auditLog: [],
    maintenances: makeMaintenances(vehicles, todayIso(now)),
  };
}
