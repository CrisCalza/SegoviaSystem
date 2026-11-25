import { z } from 'zod';
import { es } from '@/i18n/es';
import { parseIsoDate } from '@/lib/calendar';

const v = es.validation;

/**
 * "Asignar piloto": a driver and a start date between `min` (the day after the latest
 * assignment started or ended; null = no limit) and today. The database checks the same rules
 * again (assign_vehicle_driver, invalid_date).
 */
export function createAssignDriverSchema(today: string, min: string | null) {
  return z.object({
    employeeId: z.string().min(1, v.required),
    assignedFrom: z
      .string()
      .min(1, v.required)
      .refine((value) => parseIsoDate(value) !== null, v.invalidDate)
      .refine((value) => value <= today, es.drivers.notFuture)
      .refine((value) => min === null || value >= min, es.drivers.notBeforeLast),
  });
}

export type AssignDriverFormInput = z.input<ReturnType<typeof createAssignDriverSchema>>;
export type AssignDriverFormValues = z.output<ReturnType<typeof createAssignDriverSchema>>;
