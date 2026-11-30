import { countActiveWorkOrders, partsBelowMinimum } from '@/domain';
import { useParts } from '@/features/parts/api';
import { useStock } from '@/features/purchases/api';
import { useWorkOrders } from '@/features/workshop/api';

/**
 * The two workshop figures of /flotas, computed with the same functions as the lists they link
 * to (partsBelowMinimum for /inventario?bajo=1, isActiveWorkOrder for ?estado=activas), so the
 * figure and the filtered list always agree. Null while loading.
 */
export function useWorkshopFigures(): { belowMin: number | null; activeOrders: number | null } {
  const parts = useParts();
  const stock = useStock();
  const orders = useWorkOrders();
  return {
    belowMin: parts.data && stock.data ? partsBelowMinimum(parts.data, stock.data).length : null,
    activeOrders: orders.data ? countActiveWorkOrders(orders.data) : null,
  };
}
