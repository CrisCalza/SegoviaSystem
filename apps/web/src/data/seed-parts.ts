import type {
  Part,
  PartCompatibility,
  PartFile,
  Salesperson,
  SalespersonAssignment,
  Supplier,
  SupplierBranch,
  SupplierPart,
} from '@/domain';
import { addDays } from '@/lib/calendar';

/**
 * Phase B sample data: about 40 catalog parts with their compatible models, 3 suppliers with
 * 2 branches each, 6 salespeople with rotation history, and the parts each supplier sells with
 * a list price. Everything fictitious. Dates are relative to "today" (El Salvador).
 */

const T = '2026-01-15T08:00:00.000Z';
const stamp = { createdAt: T, updatedAt: T };

/** [code, name, category index (1-8), unit code, min stock, compatible model ids] */
type PartSpec = [string, string, number, string, number, string[]];

// Each model ends up with 12 to 20 compatible parts (Ficha → Compatibles is never empty).
const ALL_TRUCKS = ['vmodel-1', 'vmodel-2', 'vmodel-3', 'vmodel-4'];
const ISUZU = ['vmodel-2', 'vmodel-3'];
const TOYOTA = ['vmodel-5', 'vmodel-6'];
const HINO_FREIGHTLINER = ['vmodel-1', 'vmodel-4'];
/** Oils, filters and consumables that fit every model. */
const UNIVERSAL = [...ALL_TRUCKS, ...TOYOTA];

const PART_SPECS: PartSpec[] = [
  ['FIL-ACE-001', 'Filtro de aceite Isuzu', 1, 'unidad', 6, ISUZU],
  ['FIL-ACE-002', 'Filtro de aceite Hino', 1, 'unidad', 3, ['vmodel-1']],
  ['FIL-ACE-003', 'Filtro de aceite Freightliner', 1, 'unidad', 2, ['vmodel-4']],
  ['FIL-ACE-004', 'Filtro de aceite Toyota', 1, 'unidad', 4, TOYOTA],
  ['FIL-AIR-001', 'Filtro de aire Isuzu', 1, 'unidad', 4, ISUZU],
  ['FIL-AIR-002', 'Filtro de aire Hino', 1, 'unidad', 2, ['vmodel-1']],
  ['FIL-AIR-003', 'Filtro de aire Toyota', 1, 'unidad', 2, TOYOTA],
  ['FIL-COM-001', 'Filtro de combustible diésel', 1, 'unidad', 4, ALL_TRUCKS],
  ['FIL-CAB-001', 'Filtro de cabina', 1, 'unidad', 2, UNIVERSAL],
  ['ACE-MOT-15W40', 'Aceite de motor 15W-40', 2, 'gal', 20, ALL_TRUCKS],
  ['ACE-MOT-5W30', 'Aceite de motor 5W-30', 2, 'l', 12, TOYOTA],
  ['ACE-CAJ-80W90', 'Aceite de caja 80W-90', 2, 'gal', 6, ALL_TRUCKS],
  ['ACE-HID-068', 'Aceite hidráulico ISO 68', 2, 'l', 10, ['vmodel-4']],
  ['GRA-CHA-001', 'Grasa para chasis', 2, 'unidad', 4, ALL_TRUCKS],
  ['FRE-PAS-001', 'Pastillas de freno delanteras Isuzu', 3, 'juego', 2, ISUZU],
  ['FRE-PAS-002', 'Pastillas de freno delanteras Toyota', 3, 'juego', 2, TOYOTA],
  ['FRE-ZAP-001', 'Zapatas de freno traseras', 3, 'juego', 2, ALL_TRUCKS],
  ['FRE-LIQ-DOT4', 'Líquido de frenos DOT 4', 3, 'l', 4, UNIVERSAL],
  ['FRE-DIS-001', 'Disco de freno delantero', 3, 'unidad', 2, ['vmodel-2']],
  ['LLA-215-75', 'Llanta 215/75 R17.5', 4, 'unidad', 6, ISUZU],
  ['LLA-225-70', 'Llanta 225/70 R19.5', 4, 'unidad', 4, HINO_FREIGHTLINER],
  ['LLA-195-R15', 'Llanta 195 R15', 4, 'unidad', 4, TOYOTA],
  ['LLA-VAL-001', 'Válvula para llanta', 4, 'unidad', 10, []],
  ['ELE-BAT-100', 'Batería 12 V 100 Ah', 5, 'unidad', 2, ALL_TRUCKS],
  ['ELE-BAT-060', 'Batería 12 V 60 Ah', 5, 'unidad', 1, TOYOTA],
  ['ELE-ALT-BAN', 'Banda de alternador', 5, 'unidad', 3, HINO_FREIGHTLINER],
  ['ELE-FOC-H4', 'Foco H4 12 V', 5, 'unidad', 6, TOYOTA],
  ['ELE-FUS-KIT', 'Juego de fusibles', 5, 'kit', 2, UNIVERSAL],
  ['ELE-CAB-001', 'Cable de batería', 5, 'm', 5, []],
  ['SUS-AMO-001', 'Amortiguador delantero Isuzu', 6, 'unidad', 2, ISUZU],
  ['SUS-AMO-002', 'Amortiguador trasero Hino', 6, 'unidad', 2, ['vmodel-1']],
  ['SUS-BUJ-001', 'Bujes de barra estabilizadora', 6, 'juego', 2, HINO_FREIGHTLINER],
  ['SUS-TER-001', 'Terminal de dirección', 6, 'unidad', 2, ['vmodel-2']],
  ['REF-ANT-001', 'Refrigerante concentrado', 7, 'gal', 8, UNIVERSAL],
  ['REF-TER-001', 'Termostato', 7, 'unidad', 2, ['vmodel-3']],
  ['REF-MAN-001', 'Manguera superior de radiador', 7, 'unidad', 2, ALL_TRUCKS],
  [
    'REF-COM-001',
    'Compresor de refrigeración del furgón',
    7,
    'unidad',
    1,
    ['vmodel-3', 'vmodel-4'],
  ],
  ['CAR-ESP-001', 'Espejo retrovisor lateral', 8, 'unidad', 2, ALL_TRUCKS],
  ['CAR-ESC-001', 'Escobillas limpiaparabrisas', 8, 'juego', 4, UNIVERSAL],
  ['CAR-CIN-001', 'Cinta reflectiva', 8, 'm', 20, []],
];

/** Compatibility limited to some years: [code, model id, year from, year to]. */
const YEAR_RANGES: Array<[string, string, number | null, number | null]> = [
  ['FRE-DIS-001', 'vmodel-2', 2018, null],
  ['SUS-TER-001', 'vmodel-2', null, 2019],
];

export function makeCatalogParts(): Part[] {
  return PART_SPECS.map(([internalCode, name, category, unit, minStock], i) => ({
    id: `part-${String(i + 1).padStart(3, '0')}`,
    internalCode,
    name,
    description: null,
    categoryId: `pcat-${category}`,
    unitId: `unit-${unit}`,
    minStock,
    notes: i === 0 ? 'Repuesto de ejemplo: el más usado en los servicios trimestrales.' : null,
    isActive: true,
    ...stamp,
  }));
}

export function makePartCompatibility(): PartCompatibility[] {
  return PART_SPECS.flatMap(([code, , , , , models], i) =>
    models.map((vehicleModelId) => {
      const years = YEAR_RANGES.find(([c, m]) => c === code && m === vehicleModelId);
      return {
        partId: `part-${String(i + 1).padStart(3, '0')}`,
        vehicleModelId,
        yearFrom: years?.[2] ?? null,
        yearTo: years?.[3] ?? null,
      };
    }),
  );
}

/** [id, name, tax id, phone, branches [id, name, address]] */
const SUPPLIERS: Array<[string, string, string, string, Array<[string, string, string]>]> = [
  [
    'sup-1',
    'Repuestos Ejemplo, S.A. de C.V.',
    '0614-010101-101-1',
    '2200-0001',
    [
      ['branch-1-1', 'Casa matriz', 'Bulevar Ficticio 100, San Salvador'],
      ['branch-1-2', 'Sucursal Santa Ana', 'Calle de Prueba 12, Santa Ana'],
    ],
  ],
  [
    'sup-2',
    'Distribuidora Demo Diésel',
    '0614-020202-102-2',
    '2200-0002',
    [
      ['branch-2-1', 'Bodega central', 'Carretera Ejemplo km 10, Soyapango'],
      ['branch-2-2', 'Sucursal San Miguel', 'Avenida Demo 5, San Miguel'],
    ],
  ],
  [
    'sup-3',
    'Llantas y Baterías Ficticias',
    '0614-030303-103-3',
    '2200-0003',
    [
      ['branch-3-1', 'Local Escalón', 'Paseo de Muestra 300, San Salvador'],
      ['branch-3-2', 'Local Merliot', 'Calle Inventada 8, Santa Tecla'],
    ],
  ],
];

export function makeSuppliers(): Supplier[] {
  return SUPPLIERS.map(([id, name, taxId, phone]) => ({
    id,
    name,
    taxId,
    phone,
    email: null,
    notes: 'Proveedor ficticio (datos de ejemplo)',
    isActive: true,
    ...stamp,
  }));
}

export function makeSupplierBranches(): SupplierBranch[] {
  return SUPPLIERS.flatMap(([supplierId, , , phone, branches]) =>
    branches.map(([id, name, address]) => ({
      id,
      supplierId,
      name,
      address,
      phone,
      isActive: true,
      ...stamp,
    })),
  );
}

const SALESPEOPLE: Array<[string, string, string]> = [
  ['sp-1', 'Andrea Ficticia Mejía', '7100-0001'],
  ['sp-2', 'Bruno Ejemplo Castro', '7100-0002'],
  ['sp-3', 'Carla Demo Ramírez', '7100-0003'],
  ['sp-4', 'Daniel Prueba Flores', '7100-0004'],
  ['sp-5', 'Elisa Muestra Herrera', '7100-0005'],
  ['sp-6', 'Fabio Inventado Rivas', '7100-0006'],
];

export function makeSalespeople(): Salesperson[] {
  return SALESPEOPLE.map(([id, fullName, phone]) => ({
    id,
    fullName,
    phone,
    email: null,
    isActive: true,
    ...stamp,
  }));
}

/**
 * Rotation: [salesperson, branch, start offset in days, end offset or null]. sp-1, sp-3 and
 * sp-5 moved between branches; the others stayed where they started.
 */
const ASSIGNMENTS: Array<[string, string, number, number | null]> = [
  ['sp-1', 'branch-1-2', -400, -121],
  ['sp-1', 'branch-1-1', -120, null],
  ['sp-2', 'branch-1-2', -300, null],
  ['sp-3', 'branch-2-1', -500, -201],
  ['sp-3', 'branch-2-2', -200, -31],
  ['sp-3', 'branch-2-1', -30, null],
  ['sp-4', 'branch-2-2', -250, null],
  ['sp-5', 'branch-3-2', -180, -61],
  ['sp-5', 'branch-3-1', -60, null],
  ['sp-6', 'branch-3-2', -90, null],
];

export function makeSalespersonAssignments(today: string): SalespersonAssignment[] {
  return ASSIGNMENTS.map(([salespersonId, branchId, from, to], i) => ({
    id: `spa-${i + 1}`,
    salespersonId,
    branchId,
    assignedFrom: addDays(today, from),
    assignedTo: to === null ? null : addDays(today, to),
    ...stamp,
  }));
}

/** Which categories each supplier sells, and the price per part (fictitious). */
const SUPPLIER_CATEGORIES: Record<string, number[]> = {
  'sup-1': [1, 2, 3, 6, 7, 8],
  'sup-2': [1, 2, 3, 5, 7],
  'sup-3': [4, 5],
};

export function makeSupplierParts(today: string): SupplierPart[] {
  const rows: SupplierPart[] = [];
  PART_SPECS.forEach(([code, , category], i) => {
    const partId = `part-${String(i + 1).padStart(3, '0')}`;
    for (const [supplierId, categories] of Object.entries(SUPPLIER_CATEGORIES)) {
      if (!categories.includes(category)) continue;
      const base = 5 + ((i * 7) % 40) + category * 3;
      const markup = supplierId === 'sup-2' ? 0.92 : supplierId === 'sup-3' ? 1.05 : 1;
      rows.push({
        supplierId,
        partId,
        supplierPartCode: `${supplierId.toUpperCase()}-${code}`,
        listPrice: Math.round(base * markup * 100) / 100,
        listPriceOn: addDays(today, -((i * 11) % 90)),
        leadTimeDays: supplierId === 'sup-3' ? 1 : 3,
        ...stamp,
      });
    }
  });
  return rows;
}

export function makePartFiles(): PartFile[] {
  return [];
}
