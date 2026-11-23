import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import {
  DEFAULT_PART_DIRECTION,
  DEFAULT_PART_SORT,
  PART_SORT_KEYS,
  type PartListQuery,
  type PartSortKey,
  type SortDirection,
} from './part-query';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (value: string | null) => (value && DATE.test(value) ? value : null);

/**
 * Parts list state in the URL (?q=&desde=&hasta=&orden=&pagina=), next to ?pestana=repuestos.
 * Default order: newest purchase first.
 */
export function parsePartListParams(params: URLSearchParams): Omit<PartListQuery, 'pageSize'> {
  const rawSort = params.get('orden');
  let sort: PartSortKey = DEFAULT_PART_SORT;
  let direction: SortDirection = DEFAULT_PART_DIRECTION;
  if (rawSort) {
    const key = rawSort.replace(/^-/, '');
    if ((PART_SORT_KEYS as readonly string[]).includes(key)) {
      sort = key as PartSortKey;
      direction = rawSort.startsWith('-') ? 'desc' : 'asc';
    }
  }
  const page = Number.parseInt(params.get('pagina') ?? '1', 10);
  return {
    search: params.get('q') ?? '',
    from: validDate(params.get('desde')),
    to: validDate(params.get('hasta')),
    sort,
    direction,
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

const sortParam = (key: PartSortKey, direction: SortDirection) =>
  key === DEFAULT_PART_SORT && direction === DEFAULT_PART_DIRECTION
    ? null
    : `${direction === 'desc' ? '-' : ''}${key}`;

export function usePartListParams() {
  const [params, setParams] = useSearchParams();
  const query = useMemo(() => parsePartListParams(params), [params]);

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
    setFrom: (from: string) => update({ desde: from }),
    setTo: (to: string) => update({ hasta: to }),
    /** Same column toggles direction; a new column starts ascending. */
    toggleSort: (key: PartSortKey) => {
      const direction: SortDirection =
        query.sort === key ? (query.direction === 'asc' ? 'desc' : 'asc') : 'asc';
      update({ orden: sortParam(key, direction) });
    },
    setSort: (key: PartSortKey, direction: SortDirection) =>
      update({ orden: sortParam(key, direction) }),
    setPage: (page: number) => update({ pagina: page > 1 ? String(page) : null }, false),
    clearFilters: () => update({ q: null, desde: null, hasta: null }),
  };
}
