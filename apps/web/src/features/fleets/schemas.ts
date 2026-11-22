import { z } from 'zod';
import { es } from '@/i18n/es';

const v = es.validation;

const requiredText = (max: number) =>
  z.string().trim().min(1, v.required).max(max, v.maxLength(max));

export const fleetFormSchema = z.object({
  name: requiredText(60),
  ownerName: requiredText(120),
  description: z
    .string()
    .trim()
    .max(200, v.maxLength(200))
    .transform((value) => (value === '' ? null : value)),
});

/** Values as typed in the form. */
export type FleetFormInput = z.input<typeof fleetFormSchema>;
/** Values after validation, ready for the repository. */
export type FleetFormValues = z.output<typeof fleetFormSchema>;
