import type { InventoryStock, Part, PartCompatibility, SupplierPart, Vehicle } from './models';
import type { WorkOrderStatus } from './enums';

/** Years accepted in part_compatibility (check constraint of the table). */
export const COMPATIBILITY_YEAR_MIN = 1950;
export const COMPATIBILITY_YEAR_MAX = 2100;

/**
 * The year rule of part_compatibility: the row applies when (year_from is null or year_from <=
 * year) and (year_to is null or year_to >= year). As in SQL, a vehicle without a year only
 * matches rows without bounds (any comparison with null is not true).
 */
export function coversYear(
  range: Pick<PartCompatibility, 'yearFrom' | 'yearTo'>,
  year: number | null,
): boolean {
  if (range.yearFrom === null && range.yearTo === null) return true;
  if (year === null) return false;
  return (
    (range.yearFrom === null || range.yearFrom <= year) &&
    (range.yearTo === null || range.yearTo >= year)
  );
}

/** A part is compatible with a vehicle: a row for the vehicle's model whose years cover it. */
export function isCompatibleWith(
  row: PartCompatibility,
  vehicle: { modelId: string; year: number | null },
): boolean {
  return row.vehicleModelId === vehicle.modelId && coversYear(row, vehicle.year);
}

/** ok = Disponible; low = Bajo el mínimo (some stock); out = Sin existencia. */
export type StockState = 'ok' | 'low' | 'out';

export function stockState(stock: number, minStock: number): StockState {
  if (stock <= 0) return 'out';
  if (stock < minStock) return 'low';
  return 'ok';
}

/** "Bajo el mínimo" everywhere (inventory filter, dashboard, compatible parts). */
export function isBelowMinimum(stock: number, minStock: number): boolean {
  return stock < minStock;
}

/** Quantity to buy to reach the minimum (minimum minus stock), 0 when it is not below. */
export function suggestedOrderQuantity(stock: number, minStock: number): number {
  return isBelowMinimum(stock, minStock) ? Math.round((minStock - stock) * 100) / 100 : 0;
}

/** One row of Ficha → Compatibles. */
export interface CompatiblePart {
  part: Part;
  yearFrom: number | null;
  yearTo: number | null;
  stock: number;
  minStock: number;
  state: StockState;
  belowMin: boolean;
  /** Lowest list price among the suppliers that sell it (USD), or null when none has one. */
  lowestListPrice: number | null;
}

/**
 * Builds Ficha → Compatibles from the grouped reads (part_compatibility of the model, parts,
 * inventory_stock and supplier_parts): only active parts, ordered by internal code. The same
 * function runs in both data layers, so they apply the same rule.
 */
export function buildCompatibleParts(input: {
  vehicle: Pick<Vehicle, 'modelId'> & { year: number | null };
  compatibility: PartCompatibility[];
  parts: Part[];
  stock: InventoryStock[];
  supplierParts: Pick<SupplierPart, 'partId' | 'listPrice'>[];
}): CompatiblePart[] {
  const partsById = new Map(input.parts.map((p) => [p.id, p]));
  const stockById = new Map(input.stock.map((s) => [s.partId, s.stock]));
  const lowest = new Map<string, number>();
  for (const sp of input.supplierParts) {
    if (sp.listPrice === null) continue;
    const current = lowest.get(sp.partId);
    if (current === undefined || sp.listPrice < current) lowest.set(sp.partId, sp.listPrice);
  }
  const rows: CompatiblePart[] = [];
  for (const c of input.compatibility) {
    if (!isCompatibleWith(c, input.vehicle)) continue;
    const part = partsById.get(c.partId);
    if (!part || !part.isActive) continue;
    const stock = stockById.get(part.id) ?? 0;
    rows.push({
      part,
      yearFrom: c.yearFrom,
      yearTo: c.yearTo,
      stock,
      minStock: part.minStock,
      state: stockState(stock, part.minStock),
      belowMin: isBelowMinimum(stock, part.minStock),
      lowestListPrice: lowest.get(part.id) ?? null,
    });
  }
  return rows.sort((a, b) =>
    a.part.internalCode.localeCompare(b.part.internalCode, 'es', { numeric: true }),
  );
}

/** Problem with a range of years, or null when it is valid (both empty = every year). */
export function compatibilityYearsProblem(yearFrom: number | null, yearTo: number | null) {
  for (const y of [yearFrom, yearTo]) {
    if (
      y !== null &&
      (!Number.isInteger(y) || y < COMPATIBILITY_YEAR_MIN || y > COMPATIBILITY_YEAR_MAX)
    )
      return 'out_of_range' as const;
  }
  if (yearFrom !== null && yearTo !== null && yearTo < yearFrom) return 'reversed' as const;
  return null;
}

/**
 * The parts counted as "Repuestos bajo el mínimo": active parts whose stock is below their
 * minimum. The dashboard figure and the inventory filter "Solo bajo el mínimo" both use it, so
 * they always agree.
 */
export function partsBelowMinimum<P extends Pick<Part, 'id' | 'isActive' | 'minStock'>>(
  parts: P[],
  stock: InventoryStock[],
): P[] {
  const stockById = new Map(stock.map((s) => [s.partId, s.stock]));
  return parts.filter((p) => p.isActive && isBelowMinimum(stockById.get(p.id) ?? 0, p.minStock));
}

/** "Órdenes de trabajo abiertas": open or in progress (dashboard and ?estado=activas). */
export function isActiveWorkOrder(status: WorkOrderStatus): boolean {
  return status === 'open' || status === 'in_progress';
}

export function countActiveWorkOrders(orders: { status: WorkOrderStatus }[]): number {
  return orders.filter((o) => isActiveWorkOrder(o.status)).length;
}
