import type {
  Fleet,
  FuelType,
  Maintenance,
  Part,
  PartAttachment,
  Vehicle,
  VehicleStatus,
  VehicleType,
} from '@/domain';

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
      ...stamp,
    };
  });
}

export function createSeedData(): SeedData {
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
    vehicles: [
      ...makeVehicles(SEED_FLEET_IDS.fleet1, 1, 19),
      ...makeVehicles(SEED_FLEET_IDS.fleet2, 2, 6),
    ],
    parts: [
      {
        id: 'part-1',
        vehicleId: 'veh-1-01',
        name: 'Filtro de aceite',
        partNumber: 'FA-001',
        installedOn: '2026-07-01',
        nextReplacementOn: '2026-12-01',
        notes: null,
        ...stamp,
      },
      {
        id: 'part-2',
        vehicleId: 'veh-2-01',
        name: 'Batería',
        partNumber: 'BT-12V',
        installedOn: '2024-09-01',
        nextReplacementOn: '2026-09-01',
        notes: null,
        ...stamp,
      },
    ],
    partAttachments: [],
    maintenances: [
      {
        id: 'mnt-1',
        vehicleId: 'veh-1-01',
        title: 'Servicio de 20,000 km',
        description: 'Aceite y filtros',
        status: 'completed',
        scheduledOn: '2026-10-02',
        completedOn: '2026-10-02',
        mileageKm: 20000,
        costUsd: 145.5,
        ...stamp,
      },
    ],
  };
}
