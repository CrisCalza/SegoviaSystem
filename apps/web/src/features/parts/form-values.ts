import type { Part } from '@/domain';
import type { PartFormInput } from './schemas';

/** Form values (strings) for a part, or defaults for a new one (quantity 1). */
export function toPartFormInput(part: Part | null): PartFormInput {
  return {
    name: part?.name ?? '',
    partNumber: part?.partNumber ?? '',
    purchasedFrom: part?.purchasedFrom ?? '',
    purchasedOn: part?.purchasedOn ?? '',
    quantity: part ? String(part.quantity) : '1',
    unitCostUsd: part?.unitCostUsd === null || !part ? '' : String(part.unitCostUsd),
    notes: part?.notes ?? '',
  };
}
