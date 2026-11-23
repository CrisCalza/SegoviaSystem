import type { Part } from '@/domain';

type Priced = Pick<Part, 'quantity' | 'unitCostUsd'>;

/** Integer hundredths; quantity and cost both have at most 2 decimals. */
const hundredths = (n: number) => Math.round(n * 100);

/** Line total in cents (quantity × unit cost), or null when the cost is unknown. */
export function lineTotalCents(part: Priced): number | null {
  if (part.unitCostUsd === null) return null;
  // (q·100 × c·100) / 100 = q·c·100, computed on integers to avoid float drift.
  return Math.round((hundredths(part.quantity) * hundredths(part.unitCostUsd)) / 100);
}

export function lineTotalUsd(part: Priced): number | null {
  const cents = lineTotalCents(part);
  return cents === null ? null : cents / 100;
}

export interface PartsSummary {
  count: number;
  totalUsd: number;
  /** Parts without a unit cost: they are counted but add nothing to the total. */
  unpricedCount: number;
}

/** Sum of the given parts (e.g. every part that matches the search and filters, across pages). */
export function summarizeParts(parts: Priced[]): PartsSummary {
  let cents = 0;
  let unpricedCount = 0;
  for (const part of parts) {
    const line = lineTotalCents(part);
    if (line === null) unpricedCount += 1;
    else cents += line;
  }
  return { count: parts.length, totalUsd: cents / 100, unpricedCount };
}
