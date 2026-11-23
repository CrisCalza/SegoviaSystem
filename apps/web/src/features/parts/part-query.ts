import { foldText, type IsoDate, type PartWithStats } from '@/domain';
import { lineTotalCents, summarizeParts, type PartsSummary } from './part-totals';

export const PART_SORT_KEYS = [
  'name',
  'partNumber',
  'purchasedFrom',
  'purchasedOn',
  'quantity',
  'unitCost',
  'total',
] as const;
export type PartSortKey = (typeof PART_SORT_KEYS)[number];
export type SortDirection = 'asc' | 'desc';

export const PARTS_PAGE_SIZE = 10;
export const DEFAULT_PART_SORT: PartSortKey = 'purchasedOn';
export const DEFAULT_PART_DIRECTION: SortDirection = 'desc';

export interface PartListQuery {
  search: string;
  /** Inclusive bounds (YYYY-MM-DD). When any bound is set, undated parts are excluded. */
  from: IsoDate | null;
  to: IsoDate | null;
  sort: PartSortKey;
  direction: SortDirection;
  /** 1-based; clamped to the available pages. */
  page: number;
  pageSize?: number;
}

export interface PartListResult {
  rows: PartWithStats[];
  total: number;
  page: number;
  pageCount: number;
  /** Totals of every matching part (all pages), not just the visible page. */
  summary: PartsSummary;
}

const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

const sortValue: Record<PartSortKey, (p: PartWithStats) => string | number | null> = {
  name: (p) => p.name,
  partNumber: (p) => p.partNumber,
  purchasedFrom: (p) => p.purchasedFrom,
  purchasedOn: (p) => p.purchasedOn,
  quantity: (p) => p.quantity,
  unitCost: (p) => p.unitCostUsd,
  total: (p) => lineTotalCents(p),
};

function compareValues(x: string | number, y: string | number): number {
  return typeof x === 'number' && typeof y === 'number'
    ? x - y
    : collator.compare(String(x), String(y));
}

function matches(part: PartWithStats, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const haystack = foldText([part.name, part.partNumber ?? '', part.purchasedFrom].join(' '));
  return terms.every((term) => haystack.includes(term));
}

function inRange(part: PartWithStats, from: IsoDate | null, to: IsoDate | null): boolean {
  if (!from && !to) return true;
  if (!part.purchasedOn) return false;
  // ISO dates compare correctly as strings.
  if (from && part.purchasedOn < from) return false;
  if (to && part.purchasedOn > to) return false;
  return true;
}

/** Search (name, code, store), date range, sort (empty values always last) and pagination. */
export function queryParts(parts: PartWithStats[], query: PartListQuery): PartListResult {
  const pageSize = query.pageSize ?? PARTS_PAGE_SIZE;
  const terms = foldText(query.search).split(/\s+/).filter(Boolean);
  const getValue = sortValue[query.sort];
  const factor = query.direction === 'asc' ? 1 : -1;

  const filtered = parts
    .filter((p) => matches(p, terms))
    .filter((p) => inRange(p, query.from, query.to))
    .sort((a, b) => {
      const x = getValue(a);
      const y = getValue(b);
      if (x === null || y === null) {
        if (x === y) return collator.compare(a.name, b.name);
        return x === null ? 1 : -1;
      }
      return compareValues(x, y) * factor || collator.compare(a.name, b.name);
    });

  const total = filtered.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.trunc(query.page) || 1), pageCount);
  const start = (page - 1) * pageSize;

  return {
    rows: filtered.slice(start, start + pageSize),
    total,
    page,
    pageCount,
    summary: summarizeParts(filtered),
  };
}
