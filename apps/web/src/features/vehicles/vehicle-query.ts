import {
  foldText,
  VEHICLE_STATUS_LABELS,
  VEHICLE_STATUSES,
  VEHICLE_TYPE_LABELS,
  type Vehicle,
  type VehicleStatus,
} from '@/domain';

export const VEHICLE_SORT_KEYS = [
  'internalCode',
  'plate',
  'brandModel',
  'year',
  'type',
  'status',
] as const;
export type VehicleSortKey = (typeof VEHICLE_SORT_KEYS)[number];
export type SortDirection = 'asc' | 'desc';

export const PAGE_SIZE = 10;

export interface VehicleListQuery {
  search: string;
  status: VehicleStatus | null;
  sort: VehicleSortKey;
  direction: SortDirection;
  /** 1-based; clamped to the available pages. */
  page: number;
  pageSize?: number;
}

export interface VehicleListResult {
  rows: Vehicle[];
  total: number;
  page: number;
  pageCount: number;
}

const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

const sortValue: Record<VehicleSortKey, (v: Vehicle) => string | number> = {
  internalCode: (v) => v.internalCode,
  plate: (v) => v.plate,
  brandModel: (v) => `${v.brand} ${v.model}`,
  year: (v) => v.year,
  type: (v) => VEHICLE_TYPE_LABELS[v.type],
  // Workflow order (Disponible, En taller, Fuera de servicio) rather than alphabetical.
  status: (v) => VEHICLE_STATUSES.indexOf(v.status),
};

function matchesSearch(vehicle: Vehicle, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const haystack = foldText(
    [vehicle.internalCode, vehicle.plate, vehicle.brand, vehicle.model].join(' '),
  );
  return terms.every((term) => haystack.includes(term));
}

/**
 * Search (internal code, plate, brand, model; accent- and case-insensitive, every word must match),
 * status filter, sort and pagination. Pure, so it is easy to test and reuse.
 */
export function queryVehicles(vehicles: Vehicle[], query: VehicleListQuery): VehicleListResult {
  const pageSize = query.pageSize ?? PAGE_SIZE;
  const terms = foldText(query.search).split(/\s+/).filter(Boolean);
  const getValue = sortValue[query.sort];
  const factor = query.direction === 'asc' ? 1 : -1;

  const filtered = vehicles
    .filter((v) => (query.status ? v.status === query.status : true))
    .filter((v) => matchesSearch(v, terms))
    .sort((a, b) => {
      const x = getValue(a);
      const y = getValue(b);
      const primary =
        typeof x === 'number' && typeof y === 'number'
          ? x - y
          : collator.compare(String(x), String(y));
      // Stable tie-breaker so pages never shuffle.
      return primary * factor || collator.compare(a.internalCode, b.internalCode);
    });

  const total = filtered.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.trunc(query.page) || 1), pageCount);
  const start = (page - 1) * pageSize;

  return { rows: filtered.slice(start, start + pageSize), total, page, pageCount };
}

/** Status label for UI selects, re-exported for convenience. */
export const STATUS_OPTIONS = VEHICLE_STATUSES.map((s) => ({
  value: s,
  label: VEHICLE_STATUS_LABELS[s],
}));
