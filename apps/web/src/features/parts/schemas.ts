import { z } from 'zod';
import { es } from '@/i18n/es';

const v = es.validation;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** Digits with an optional decimal part; accepts "4.5" and "4,5". */
const DECIMAL_PATTERN = /^\d+([.,]\d+)?$/;
const TWO_DECIMALS = /^\d+([.,]\d{1,2})?$/;

const requiredText = (max: number) =>
  z.string().trim().min(1, v.required).max(max, v.maxLength(max));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, v.maxLength(max))
    .transform((value) => (value === '' ? null : value));

/**
 * Parses a decimal typed as text, with one clear Spanish message per problem.
 * `negativeMessage` is shown for "-5" (instead of a generic "not a number").
 */
function parseDecimal(value: string, ctx: z.RefinementCtx, negativeMessage: string): number {
  const fail = (message: string) => {
    ctx.addIssue({ code: 'custom', message });
    return z.NEVER;
  };
  if (value.startsWith('-')) return fail(negativeMessage);
  if (!DECIMAL_PATTERN.test(value)) return fail(v.number);
  if (!TWO_DECIMALS.test(value)) return fail(v.maxTwoDecimals);
  return Number(value.replace(',', '.'));
}

export const partFormSchema = z.object({
  name: requiredText(80),
  partNumber: optionalText(40),
  purchasedFrom: requiredText(80),
  purchasedOn: z
    .string()
    .refine((value) => value === '' || DATE_PATTERN.test(value), v.invalidDate)
    .transform((value) => (value === '' ? null : value)),
  quantity: z
    .string()
    .trim()
    .min(1, v.required)
    .transform((value, ctx) => parseDecimal(value, ctx, v.quantityPositive))
    .refine((n) => n > 0, v.quantityPositive),
  /** Optional: empty means "unknown cost" (null). */
  unitCostUsd: z
    .string()
    .trim()
    .transform((value, ctx) => (value === '' ? null : parseDecimal(value, ctx, v.costNonNegative))),
  notes: optionalText(1000),
});

/** Values as typed in the form (all strings). */
export type PartFormInput = z.input<typeof partFormSchema>;
/** Validated values: a CreatePartInput without vehicleId. */
export type PartFormValues = z.output<typeof partFormSchema>;
