import { z } from 'zod';
import { es } from '@/i18n/es';

const v = es.validation;

/** Digits with an optional decimal part; accepts "4.5" and "4,5". */
const DECIMAL_PATTERN = /^\d+([.,]\d+)?$/;
const TWO_DECIMALS = /^\d+([.,]\d{1,2})?$/;

/**
 * Parses a decimal typed as text (≤ 2 decimals), with one clear Spanish message per problem.
 * `negativeMessage` is shown for "-5" instead of a generic "not a number". Use inside a zod
 * `.transform((value, ctx) => parseDecimal(value, ctx, message))`.
 */
export function parseDecimal(value: string, ctx: z.RefinementCtx, negativeMessage: string): number {
  const fail = (message: string) => {
    ctx.addIssue({ code: 'custom', message });
    return z.NEVER;
  };
  if (value.startsWith('-')) return fail(negativeMessage);
  if (!DECIMAL_PATTERN.test(value)) return fail(v.number);
  if (!TWO_DECIMALS.test(value)) return fail(v.maxTwoDecimals);
  return Number(value.replace(',', '.'));
}

/** Optional money field: "" → null, otherwise a decimal ≥ 0 with ≤ 2 decimals. */
export const optionalMoney = z
  .string()
  .trim()
  .transform((value, ctx) => (value === '' ? null : parseDecimal(value, ctx, v.costNonNegative)));
