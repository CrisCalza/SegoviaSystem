import type {
  Fleet,
  FuelType,
  Maintenance,
  MaintenanceRecurrence,
  Part,
  PartAttachment,
  Vehicle,
  VehicleStatus,
  VehicleType,
} from '@/domain';
import { addMonths } from '@/features/maintenances/dates';
import { addDays as addDaysIso, todayIso } from '@/lib/calendar';

/**
 * Fictitious sample data for mock mode. Owners, plates, codes and VINs are invented: no real data.
 * Generated deterministically so tests and screenshots are stable.
 */
export interface SeedData {
  fleets: Fleet[];
  vehicles: Vehicle[];
  parts: Part[];
  partAttachments: PartAttachment[];
  maintenances: Maintenance[];
}

const T = '2026-01-15T08:00:00.000Z';
const stamp = { createdAt: T, updatedAt: T };

export const SEED_FLEET_IDS = { fleet1: 'fleet-1', fleet2: 'fleet-2' } as const;

interface ModelSpec {
  brand: string;
  model: string;
  type: VehicleType;
  fuelType: FuelType;
}

const MODELS: ModelSpec[] = [
  { brand: 'Hino', model: 'Serie 300', type: 'truck', fuelType: 'diesel' },
  { brand: 'Isuzu', model: 'NPR', type: 'truck', fuelType: 'diesel' },
  { brand: 'Isuzu', model: 'NQR', type: 'refrigerated_truck', fuelType: 'diesel' },
  { brand: 'Mitsubishi Fuso', model: 'Canter', type: 'truck', fuelType: 'diesel' },
  { brand: 'Freightliner', model: 'M2 106', type: 'refrigerated_truck', fuelType: 'diesel' },
  { brand: 'International', model: 'MV607', type: 'truck', fuelType: 'diesel' },
  { brand: 'Hyundai', model: 'HD78', type: 'truck', fuelType: 'diesel' },
  { brand: 'Toyota', model: 'Hiace', type: 'van', fuelType: 'gasoline' },
  { brand: 'Nissan', model: 'Urvan', type: 'van', fuelType: 'diesel' },
  { brand: 'Toyota', model: 'Hilux', type: 'pickup', fuelType: 'diesel' },
  { brand: 'Hino', model: 'Dutro Hybrid', type: 'truck', fuelType: 'hybrid' },
  { brand: 'Honda', model: 'XR150', type: 'motorcycle', fuelType: 'gasoline' },
];

const COLORS = ['Blanco', 'Gris plata', 'Azul', 'Rojo', 'Negro', 'Blanco perla', 'Verde'];

/** Mostly available, a few in the shop, a couple out of service. */
const STATUS_CYCLE: VehicleStatus[] = [
  'available',
  'available',
  'in_shop',
  'available',
  'available',
  'out_of_service',
  'available',
  'in_shop',
];

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

function addDays(base: string, days: number): string {
  const d = new Date(`${base}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function makeVehicles(fleetId: string, fleetNumber: number, count: number): Vehicle[] {
  return Array.from({ length: count }, (_, i) => {
    const n = i + 1;
    const seq = fleetNumber * 7 + i * 5;
    const spec = MODELS[seq % MODELS.length] as ModelSpec;
    const year = 2014 + ((n * 7 + fleetNumber * 3) % 10); // 2014–2023, all years used
    const ageYears = 2026 - year;
    const status = STATUS_CYCLE[(i + fleetNumber) % STATUS_CYCLE.length] as VehicleStatus;
    const platePrefix = spec.type === 'motorcycle' ? 'M' : spec.type === 'pickup' ? 'P' : 'C';
    return {
      id: `veh-${fleetNumber}-${pad(n, 2)}`,
      fleetId,
      internalCode: `F${fleetNumber}-${pad(n, 3)}`,
      plate: `${platePrefix}-${fleetNumber}${pad(n * 37 + 100, 5)}`,
      // Fictitious, but valid VIN alphabet (no I, O or Q) so seed vehicles pass form validation.
      vin: `JDEM${fleetNumber}${pad(n * 7919, 12)}`,
      brand: spec.brand,
      model: spec.model,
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

/**
 * @param now Reference date: part purchases fall within the 12 months before it,
 *            so the demo always looks current.
 */
interface PartSpec {
  name: string;
  partNumber: string;
  quantity: number;
  unitCostUsd: number;
}

/** Common consumables for delivery trucks (fictitious codes and prices). */
const PART_CATALOG: PartSpec[] = [
  {
    name: 'Aceite de motor 15W-40 (galón)',
    partNumber: 'AC-15W40',
    quantity: 4,
    unitCostUsd: 28.5,
  },
  { name: 'Filtro de aceite', partNumber: 'FO-221', quantity: 1, unitCostUsd: 12.75 },
  { name: 'Filtro de aire', partNumber: 'FA-310', quantity: 1, unitCostUsd: 24.9 },
  { name: 'Filtro de combustible', partNumber: 'FC-118', quantity: 1, unitCostUsd: 18.4 },
  {
    name: 'Pastillas de freno delanteras (juego)',
    partNumber: 'PF-450',
    quantity: 1,
    unitCostUsd: 64,
  },
  { name: 'Llanta 215/75 R17.5', partNumber: 'LL-2157', quantity: 2, unitCostUsd: 185 },
  { name: 'Batería 12 V 100 Ah', partNumber: 'BT-100', quantity: 1, unitCostUsd: 142 },
  { name: 'Refrigerante (galón)', partNumber: 'RF-050', quantity: 2, unitCostUsd: 11.25 },
  { name: 'Banda de alternador', partNumber: 'BA-090', quantity: 1, unitCostUsd: 21.6 },
  { name: 'Aceite hidráulico (litros)', partNumber: 'AH-068', quantity: 2.5, unitCostUsd: 7.4 },
  { name: 'Bujías', partNumber: 'BJ-004', quantity: 4, unitCostUsd: 6.8 },
  { name: 'Escobillas limpiaparabrisas', partNumber: 'EL-022', quantity: 2, unitCostUsd: 9.95 },
];

/** Invented store names (clearly fictitious). */
const STORES = [
  'Repuestos Ejemplo Norte',
  'Distribuidora Demo Diésel',
  'Llantera Ficticia Express',
  'Baterías de Prueba, S.A.',
  'Autopartes Muestra Centro',
];

/** F1-001 gets 8 parts; the rest get between 0 and 4. */
function partCountFor(vehicleId: string, index: number): number {
  return vehicleId === 'veh-1-01' ? 8 : (index * 3 + 1) % 5;
}

function isoDaysBefore(now: Date, days: number): string {
  return addDaysIso(todayIso(now), -days);
}

function makeParts(vehicles: Vehicle[], now: Date): Part[] {
  return vehicles.flatMap((vehicle, vIndex) =>
    Array.from({ length: partCountFor(vehicle.id, vIndex) }, (_, k) => {
      const spec = PART_CATALOG[(vIndex * 5 + k * 7) % PART_CATALOG.length] as PartSpec;
      return {
        id: `part-${vehicle.id.slice(4)}-${pad(k + 1, 2)}`,
        vehicleId: vehicle.id,
        name: spec.name,
        partNumber: spec.partNumber,
        purchasedFrom: STORES[(vIndex + k * 2) % STORES.length] as string,
        // Spread over the last 12 months (0–359 days ago).
        purchasedOn: isoDaysBefore(now, (vIndex * 37 + k * 43 + 5) % 360),
        quantity: spec.quantity,
        unitCostUsd: spec.unitCostUsd,
        notes: k === 0 && vIndex % 4 === 0 ? 'Compra de ejemplo con garantía de 6 meses.' : null,
        ...stamp,
      };
    }),
  );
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

function makeMaintenances(vehicles: Vehicle[], today: string): Maintenance[] {
  const items: Maintenance[] = [];
  const base = {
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

export function createSeedData(now: Date = new Date()): SeedData {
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
    vehicles,
    parts: makeParts(vehicles, now),
    partAttachments: [],
    maintenances: makeMaintenances(vehicles, todayIso(now)),
  };
}
