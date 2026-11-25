import {
  foldText,
  type Maintenance,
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
  'nextMaintenance',
] as const;
export type VehicleSortKey = (typeof VEHICLE_SORT_KEYS)[number];
export type SortDirection = 'asc' | 'desc';

export const PAGE_SIZE = 10;

export interface VehicleListQuery {
  search: string;
  status: VehicleStatus | null;
  /** Only vehicles of this vehicle model (vehicle_models.id). */
  modelId?: string | null;
  /** Only vehicles with at least one overdue scheduled maintenance. */
  overdueOnly: boolean;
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

/** Maintenance data the list needs (computed from the scheduled maintenances). */
export interface VehicleMaintenanceContext {
  /** Earliest scheduled maintenance per vehicle. */
  nextByVehicle: Map<string, Maintenance>;
  /** Today in El Salvador (YYYY-MM-DD). */
  today: string;
}

const EMPTY_CONTEXT: VehicleMaintenanceContext = { nextByVehicle: new Map(), today: '' };

type SortValue = (v: Vehicle, ctx: VehicleMaintenanceContext) => string | number | null;

const sortValue: Record<VehicleSortKey, SortValue> = {
  internalCode: (v) => v.internalCode,
  plate: (v) => v.plate,
  brandModel: (v) => `${v.brand} ${v.model}`,
  year: (v) => v.year,
  type: (v) => VEHICLE_TYPE_LABELS[v.type],
  // Workflow order (Disponible, En taller, Fuera de servicio) rather than alphabetical.
  status: (v) => VEHICLE_STATUSES.indexOf(v.status),
  // Vehicles without a scheduled maintenance go last in both directions.
  nextMaintenance: (v, ctx) => ctx.nextByVehicle.get(v.id)?.scheduledOn ?? null,
};

/** The earliest scheduled maintenance is the oldest one, so it decides whether any is overdue. */
function hasOverdue(vehicle: Vehicle, ctx: VehicleMaintenanceContext): boolean {
  const next = ctx.nextByVehicle.get(vehicle.id);
  return next !== undefined && next.scheduledOn < ctx.today;
}

function matchesSearch(vehicle: Vehicle, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const haystack = foldText(
    [vehicle.internalCode, vehicle.plate, vehicle.brand, vehicle.model].join(' '),
  );
  return terms.every((term) => haystack.includes(term));
}

/**
 * Search (internal code, plate, brand, model; accent- and case-insensitive, every word must match),
 * status filter, model filter, "with overdue maintenance" filter, sort and pagination. Pure and
 * easy to test.
 */
export function queryVehicles(
  vehicles: Vehicle[],
  query: VehicleListQuery,
  context: VehicleMaintenanceContext = EMPTY_CONTEXT,
): VehicleListResult {
  const pageSize = query.pageSize ?? PAGE_SIZE;
  const terms = foldText(query.search).split(/\s+/).filter(Boolean);
  const getValue = sortValue[query.sort];
  const factor = query.direction === 'asc' ? 1 : -1;

  const filtered = vehicles
    .filter((v) => (query.status ? v.status === query.status : true))
    .filter((v) => (query.modelId ? v.modelId === query.modelId : true))
    .filter((v) => !query.overdueOnly || hasOverdue(v, context))
    .filter((v) => matchesSearch(v, terms))
    .sort((a, b) => {
      const x = getValue(a, context);
      const y = getValue(b, context);
      if (x === null || y === null) {
        if (x !== y) return x === null ? 1 : -1;
        return collator.compare(a.internalCode, b.internalCode);
      }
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

/** Counts for the filter chips (whole fleet, search not applied). */
export interface VehicleFilterCounts {
  all: number;
  byStatus: Record<VehicleStatus, number>;
  /** Vehicles with at least one overdue scheduled maintenance. */
  overdue: number;
}

export function countVehicleFilters(
  vehicles: Vehicle[],
  context: VehicleMaintenanceContext = EMPTY_CONTEXT,
): VehicleFilterCounts {
  const byStatus = Object.fromEntries(VEHICLE_STATUSES.map((s) => [s, 0])) as Record<
    VehicleStatus,
    number
  >;
  let overdue = 0;
  for (const v of vehicles) {
    byStatus[v.status] += 1;
    if (hasOverdue(v, context)) overdue++;
  }
  return { all: vehicles.length, byStatus, overdue };
}

/** Status label for UI selects, re-exported for convenience. */
export const STATUS_OPTIONS = VEHICLE_STATUSES.map((s) => ({
  value: s,
  label: VEHICLE_STATUS_LABELS[s],
}));
