import { z } from 'zod';
import { FUEL_TYPES, normalizeCode, VEHICLE_STATUSES, VEHICLE_TYPES } from '@/domain';
import { es } from '@/i18n/es';

const v = es.validation;

export const MIN_VEHICLE_YEAR = 1980;
export const maxVehicleYear = (now: Date = new Date()) => now.getFullYear() + 1;

const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 -]*$/;
/** 17 characters, no I, O or Q (ISO 3779). */
const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const requiredText = (max: number) =>
  z.string().trim().min(1, v.required).max(max, v.maxLength(max));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, v.maxLength(max))
    .transform((value) => (value === '' ? null : value));

const code = (max: number) =>
  requiredText(max).regex(CODE_PATTERN, v.plateFormat).transform(normalizeCode);

/** Select fields start empty (""), so "required" is checked before the enum. */
const requiredEnum = <const T extends readonly [string, ...string[]]>(values: T) =>
  z
    .string()
    .min(1, v.required)
    .pipe(z.enum(values, { error: v.invalidOption }));

/** Numeric inputs arrive as strings. */
const integerField = (min: number, max: number, rangeMessage: string) =>
  z
    .string()
    .trim()
    .min(1, v.required)
    .transform(Number)
    .pipe(
      z.number({ error: v.number }).int(v.integer).min(min, rangeMessage).max(max, rangeMessage),
    );

/**
 * Vehicle form. Built per call so "current year + 1" is evaluated when the form is used.
 * Uniqueness of plate and internal code is checked against the repository on submit.
 */
export function createVehicleSchema(now: Date = new Date()) {
  const maxYear = maxVehicleYear(now);
  return z.object({
    fleetId: z.string().min(1, v.required),
    internalCode: code(20),
    plate: code(15),
    vin: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase())
      .refine((value) => value === '' || VIN_PATTERN.test(value), v.vinFormat)
      .transform((value) => (value === '' ? null : value)),
    brand: requiredText(40),
    model: requiredText(40),
    year: integerField(MIN_VEHICLE_YEAR, maxYear, v.yearRange(MIN_VEHICLE_YEAR, maxYear)),
    color: optionalText(30),
    type: requiredEnum(VEHICLE_TYPES),
    fuelType: requiredEnum(FUEL_TYPES),
    mileageKm: integerField(0, 5_000_000, v.nonNegative),
    status: requiredEnum(VEHICLE_STATUSES),
    notes: optionalText(1000),
    circulationCardExpiresOn: z
      .string()
      .refine((value) => value === '' || DATE_PATTERN.test(value), v.invalidDate)
      .transform((value) => (value === '' ? null : value)),
  });
}

export type VehicleSchema = ReturnType<typeof createVehicleSchema>;
/** Values as typed in the form (all strings). */
export type VehicleFormInput = z.input<VehicleSchema>;
/** Validated values: exactly a CreateVehicleInput. */
export type VehicleFormValues = z.output<VehicleSchema>;

export const CARD_FILE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;
export const CARD_FILE_ACCEPT = '.jpg,.jpeg,.png,.webp,.pdf,' + CARD_FILE_TYPES.join(',');
export const CARD_FILE_MAX_MB = 10;
export const CARD_FILE_MAX_BYTES = CARD_FILE_MAX_MB * 1024 * 1024;

/** Validates a circulation card file before uploading. Returns an error message or null. */
export function validateCardFile(file: { type: string; size: number }): string | null {
  const t = es.circulationCard;
  if (!(CARD_FILE_TYPES as readonly string[]).includes(file.type)) return t.invalidType;
  if (file.size === 0) return t.emptyFile;
  if (file.size > CARD_FILE_MAX_BYTES) return t.tooLarge(CARD_FILE_MAX_MB);
  return null;
}
