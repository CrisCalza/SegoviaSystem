import { z } from 'zod';
import type { Part } from '@/domain';
import { es } from '@/i18n/es';
import { parseDecimal } from '@/lib/form-numbers';

const v = es.validation;
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, v.maxLength(max))
    .transform((value) => (value === '' ? null : value));

/** Catalog part form. The code is normalized (upper case, single spaces) when saved. */
export const partSchema = z.object({
  internalCode: z.string().trim().min(1, v.required).max(40, v.maxLength(40)),
  name: z.string().trim().min(1, v.required).max(160, v.maxLength(160)),
  description: optionalText(500),
  categoryId: z.string().min(1, v.required),
  unitId: z.string().min(1, v.required),
  minStock: z
    .string()
    .trim()
    .min(1, v.required)
    .transform((value, ctx) => parseDecimal(value, ctx, v.nonNegative)),
  notes: optionalText(1000),
  isActive: z.boolean(),
});

export type PartFormInput = z.input<typeof partSchema>;
export type PartFormValues = z.output<typeof partSchema>;

export function toPartFormInput(part: Part | null): PartFormInput {
  return {
    internalCode: part?.internalCode ?? '',
    name: part?.name ?? '',
    description: part?.description ?? '',
    categoryId: part?.categoryId ?? '',
    unitId: part?.unitId ?? '',
    minStock: part ? String(part.minStock) : '0',
    notes: part?.notes ?? '',
    isActive: part?.isActive ?? true,
  };
}

const year = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (value === '') return null;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1950 || n > 2100) {
      ctx.addIssue({ code: 'custom', message: v.yearRange(1950, 2100) });
      return z.NEVER;
    }
    return n;
  });

/** A compatible model with an optional range of years. */
export const compatibilitySchema = z
  .object({
    vehicleModelId: z.string().min(1, v.required),
    yearFrom: year,
    yearTo: year,
  })
  .refine((c) => c.yearFrom === null || c.yearTo === null || c.yearTo >= c.yearFrom, {
    path: ['yearTo'],
    message: es.parts.compatibility.invalidYears,
  });

export type CompatibilityFormInput = z.input<typeof compatibilitySchema>;
export type CompatibilityFormValues = z.output<typeof compatibilitySchema>;

/** Ficha → Compatibles → Agregar: at least one part and an optional range (empty = every year). */
export const compatibilityBatchSchema = z
  .object({
    partIds: z.array(z.string()).min(1, es.compatibleParts.dialog.pickOne),
    yearFrom: year,
    yearTo: year,
  })
  .refine((c) => c.yearFrom === null || c.yearTo === null || c.yearTo >= c.yearFrom, {
    path: ['yearTo'],
    message: es.compatibleParts.dialog.reversedYears,
  });

export type CompatibilityBatchInput = z.input<typeof compatibilityBatchSchema>;
export type CompatibilityBatchValues = z.output<typeof compatibilityBatchSchema>;
