import type { Fleet, Maintenance, Part, PartAttachment, Vehicle } from '@/domain';

/**
 * Fictitious sample data for mock mode. Names and plates are invented — no real data.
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

export function createSeedData(): SeedData {
  return {
    fleets: [
      {
        id: 'fleet-norte',
        name: 'Flota Norte (ejemplo)',
        description: 'Rutas ficticias zona norte',
        ...stamp,
      },
      {
        id: 'fleet-costa',
        name: 'Flota Costa (ejemplo)',
        description: 'Rutas ficticias zona costera',
        ...stamp,
      },
    ],
    vehicles: [
      {
        id: 'veh-n1',
        fleetId: 'fleet-norte',
        plate: 'C-000101',
        type: 'truck',
        brand: 'Marca A',
        model: 'Modelo 1',
        year: 2021,
        status: 'available',
        mileageKm: 84210,
        circulationCardExpiresOn: '2027-03-31',
        ...stamp,
      },
      {
        id: 'veh-n2',
        fleetId: 'fleet-norte',
        plate: 'C-000102',
        type: 'van',
        brand: 'Marca B',
        model: 'Modelo 2',
        year: 2022,
        status: 'in_shop',
        mileageKm: 51300,
        circulationCardExpiresOn: '2026-12-01',
        ...stamp,
      },
      {
        id: 'veh-n3',
        fleetId: 'fleet-norte',
        plate: 'P-000103',
        type: 'pickup',
        brand: 'Marca C',
        model: 'Modelo 3',
        year: 2019,
        status: 'out_of_service',
        mileageKm: 160450,
        circulationCardExpiresOn: '2026-06-30',
        ...stamp,
      },
      {
        id: 'veh-c1',
        fleetId: 'fleet-costa',
        plate: 'C-000201',
        type: 'truck',
        brand: 'Marca A',
        model: 'Modelo 1',
        year: 2023,
        status: 'available',
        mileageKm: 22870,
        circulationCardExpiresOn: '2027-08-15',
        ...stamp,
      },
      {
        id: 'veh-c2',
        fleetId: 'fleet-costa',
        plate: 'C-000202',
        type: 'van',
        brand: 'Marca B',
        model: 'Modelo 2',
        year: 2020,
        status: 'available',
        mileageKm: 97640,
        circulationCardExpiresOn: '2027-01-20',
        ...stamp,
      },
      {
        id: 'veh-c3',
        fleetId: 'fleet-costa',
        plate: 'M-000203',
        type: 'motorcycle',
        brand: 'Marca D',
        model: 'Modelo 4',
        year: 2024,
        status: 'in_shop',
        mileageKm: 8120,
        circulationCardExpiresOn: '2027-05-10',
        ...stamp,
      },
    ],
    parts: [
      {
        id: 'part-1',
        vehicleId: 'veh-n1',
        name: 'Filtro de aceite',
        partNumber: 'FA-001',
        installedOn: '2026-07-01',
        nextReplacementOn: '2026-12-01',
        notes: null,
        ...stamp,
      },
      {
        id: 'part-2',
        vehicleId: 'veh-n1',
        name: 'Llantas delanteras',
        partNumber: null,
        installedOn: '2025-11-10',
        nextReplacementOn: '2027-05-10',
        notes: null,
        ...stamp,
      },
      {
        id: 'part-3',
        vehicleId: 'veh-c2',
        name: 'Batería',
        partNumber: 'BT-12V',
        installedOn: '2024-09-01',
        nextReplacementOn: '2026-09-01',
        notes: 'Revisar bornes',
        ...stamp,
      },
    ],
    partAttachments: [],
    maintenances: [
      {
        id: 'mnt-1',
        vehicleId: 'veh-n2',
        title: 'Cambio de frenos',
        description: null,
        status: 'in_progress',
        scheduledOn: '2026-11-18',
        completedOn: null,
        mileageKm: 51300,
        costUsd: null,
        ...stamp,
      },
      {
        id: 'mnt-2',
        vehicleId: 'veh-c1',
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
