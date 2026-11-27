import { z } from 'zod';
import type { Supplier, SupplierBranch } from '@/domain';
import { es } from '@/i18n/es';
import { parseIsoDate } from '@/lib/calendar';
import { optionalMoney } from '@/lib/form-numbers';

const v = es.validation;
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, v.maxLength(max))
    .transform((value) => (value === '' ? null : value));
const isValidIsoDate = (value: string) => parseIsoDate(value) !== null;
const isoDate = z.string().refine(isValidIsoDate, v.invalidDate);

export const supplierSchema = z.object({
  name: z.string().trim().min(1, v.required).max(160, v.maxLength(160)),
  taxId: optionalText(30),
  phone: optionalText(30),
  email: optionalText(120),
  notes: optionalText(1000),
  isActive: z.boolean(),
});
export type SupplierFormInput = z.input<typeof supplierSchema>;
export type SupplierFormValues = z.output<typeof supplierSchema>;
export function toSupplierFormInput(s: Supplier | null): SupplierFormInput {
  return {
    name: s?.name ?? '',
    taxId: s?.taxId ?? '',
    phone: s?.phone ?? '',
    email: s?.email ?? '',
    notes: s?.notes ?? '',
    isActive: s?.isActive ?? true,
  };
}

export const branchSchema = z.object({
  name: z.string().trim().min(1, v.required).max(120, v.maxLength(120)),
  address: optionalText(300),
  phone: optionalText(30),
  isActive: z.boolean(),
});
export type BranchFormInput = z.input<typeof branchSchema>;
export type BranchFormValues = z.output<typeof branchSchema>;
export function toBranchFormInput(b: SupplierBranch | null): BranchFormInput {
  return {
    name: b?.name ?? '',
    address: b?.address ?? '',
    phone: b?.phone ?? '',
    isActive: b?.isActive ?? true,
  };
}

export const salespersonSchema = z.object({
  fullName: z.string().trim().min(1, v.required).max(120, v.maxLength(120)),
  phone: optionalText(30),
  email: optionalText(120),
  branchId: z.string().min(1, v.required),
  assignedFrom: isoDate,
});
export type SalespersonFormInput = z.input<typeof salespersonSchema>;
export type SalespersonFormValues = z.output<typeof salespersonSchema>;

export const moveSchema = z.object({
  branchId: z.string().min(1, v.required),
  assignedFrom: isoDate,
});
export type MoveFormInput = z.input<typeof moveSchema>;
export type MoveFormValues = z.output<typeof moveSchema>;

const optionalDays = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (value === '') return null;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0) {
      ctx.addIssue({ code: 'custom', message: v.nonNegative });
      return z.NEVER;
    }
    return n;
  });

export const supplierPartSchema = z.object({
  partId: z.string().min(1, v.required),
  supplierPartCode: optionalText(60),
  listPrice: optionalMoney,
  listPriceOn: z
    .string()
    .transform((value) => (value === '' ? null : value))
    .refine((value) => value === null || isValidIsoDate(value), v.invalidDate),
  leadTimeDays: optionalDays,
});
export type SupplierPartFormInput = z.input<typeof supplierPartSchema>;
export type SupplierPartFormValues = z.output<typeof supplierPartSchema>;
