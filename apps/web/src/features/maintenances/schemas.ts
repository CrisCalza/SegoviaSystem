import { z } from 'zod';
import type { Maintenance } from '@/domain';
import { es } from '@/i18n/es';
import { parseIsoDate, todayIso } from '@/lib/calendar';
import { optionalMoney } from '@/lib/form-numbers';

const v = es.validation;

export const MAX_REPEAT_MONTHS = 24;
export const DEFAULT_REPEAT_MONTHS = 3;
/** Select value for "No repetir". */
export const NO_REPEAT = 'none';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, v.maxLength(max))
    .transform((value) => (value === '' ? null : value));

const requiredDate = z
  .string()
  .min(1, v.required)
  // Only one message when empty ("obligatorio"), not also "fecha no válida".
  .refine((value) => value === '' || parseIsoDate(value) !== null, v.invalidDate);

/** Schedule / edit form. "Repetir" is a select: "none" or "1"–"24" months. */
export const scheduleSchema = z.object({
  maintenanceTypeId: z.string().transform((value) => (value === '' ? null : value)),
  title: z.string().trim().min(1, v.required).max(120, v.maxLength(120)),
  description: optionalText(500),
  scheduledOn: requiredDate,
  repeat: z
    .string()
    .refine((value) => {
      if (value === NO_REPEAT) return true;
      const n = Number(value);
      return Number.isInteger(n) && n >= 1 && n <= MAX_REPEAT_MONTHS;
    }, v.repeatRange)
    .transform((value) =>
      value === NO_REPEAT ? null : { unit: 'months' as const, every: Number(value) },
    ),
  notes: optionalText(1000),
});

export type ScheduleFormInput = z.input<typeof scheduleSchema>;
export type ScheduleFormValues = z.output<typeof scheduleSchema>;

export function toScheduleFormInput(m: Maintenance | null): ScheduleFormInput {
  return {
    maintenanceTypeId: m?.maintenanceTypeId ?? '',
    title: m?.title ?? '',
    description: m?.description ?? '',
    scheduledOn: m?.scheduledOn ?? '',
    repeat: m
      ? m.recurrence
        ? String(m.recurrence.every)
        : NO_REPEAT
      : String(DEFAULT_REPEAT_MONTHS),
    notes: m?.notes ?? '',
  };
}

/** "Marcar como hecho". Built per call so "today" (El Salvador) is evaluated when used. */
export function createCompleteSchema(today: string = todayIso()) {
  return z.object({
    completedOn: requiredDate.refine(
      (value) => value <= today,
      es.maintenances.complete.futureDate,
    ),
    mileageKm: z
      .string()
      .trim()
      .refine((value) => value === '' || /^\d+$/.test(value), v.mileageInteger)
      .transform((value) => (value === '' ? null : Number(value))),
    costUsd: optionalMoney,
    completionNotes: optionalText(1000),
  });
}

export type CompleteFormInput = z.input<ReturnType<typeof createCompleteSchema>>;
export type CompleteFormValues = z.output<ReturnType<typeof createCompleteSchema>>;
