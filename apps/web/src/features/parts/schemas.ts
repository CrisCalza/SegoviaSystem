import { z } from 'zod';
import { es } from '@/i18n/es';
import { parseDecimal } from '@/lib/form-numbers';

const v = es.validation;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const requiredText = (max: number) =>
  z.string().trim().min(1, v.required).max(max, v.maxLength(max));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, v.maxLength(max))
    .transform((value) => (value === '' ? null : value));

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
