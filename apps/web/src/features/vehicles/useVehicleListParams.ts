import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { VEHICLE_STATUSES, type VehicleStatus } from '@/domain';
import {
  VEHICLE_SORT_KEYS,
  type SortDirection,
  type VehicleListQuery,
  type VehicleSortKey,
} from './vehicle-query';

const DEFAULT_SORT: VehicleSortKey = 'internalCode';

/**
 * Reads/writes list state in the URL (?q=&estado=&modelo=&vencidos=1&orden=&pagina=), so Back and
 * links keep it.
 */
export function parseListParams(params: URLSearchParams): Omit<VehicleListQuery, 'pageSize'> {
  const rawStatus = params.get('estado');
  const status = (VEHICLE_STATUSES as readonly string[]).includes(rawStatus ?? '')
    ? (rawStatus as VehicleStatus)
    : null;

  const rawSort = params.get('orden') ?? DEFAULT_SORT;
  const direction: SortDirection = rawSort.startsWith('-') ? 'desc' : 'asc';
  const sortKey = rawSort.replace(/^-/, '');
  const sort = (VEHICLE_SORT_KEYS as readonly string[]).includes(sortKey)
    ? (sortKey as VehicleSortKey)
    : DEFAULT_SORT;

  const page = Number.parseInt(params.get('pagina') ?? '1', 10);

  return {
    search: params.get('q') ?? '',
    status,
    modelId: params.get('modelo') || null,
    overdueOnly: params.get('vencidos') === '1',
    sort,
    direction,
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

export function useVehicleListParams() {
  const [params, setParams] = useSearchParams();
  const query = useMemo(() => parseListParams(params), [params]);

  const update = useCallback(
    (changes: Record<string, string | null>, resetPage = true) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null || value === '') next.delete(key);
            else next.set(key, value);
          }
          if (resetPage) next.delete('pagina');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  return {
    query,
    setSearch: (search: string) => update({ q: search }),
    setStatus: (status: VehicleStatus | null) => update({ estado: status }),
    setModel: (modelId: string | null) => update({ modelo: modelId }),
    setOverdueOnly: (on: boolean) => update({ vencidos: on ? '1' : null }),
    /** Same column toggles direction; a new column starts ascending. */
    toggleSort: (key: VehicleSortKey) => {
      const desc = query.sort === key && query.direction === 'asc';
      update({ orden: key === DEFAULT_SORT && !desc ? null : desc ? `-${key}` : key });
    },
    setSort: (key: VehicleSortKey, direction: SortDirection) =>
      update({ orden: direction === 'desc' ? `-${key}` : key }),
    setPage: (page: number) => update({ pagina: page > 1 ? String(page) : null }, false),
    clearFilters: () => update({ q: null, estado: null, modelo: null, vencidos: null }),
  };
}
