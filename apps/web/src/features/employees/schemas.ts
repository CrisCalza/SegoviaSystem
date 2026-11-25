import { z } from 'zod';
import type { Employee } from '@/domain';
import { es } from '@/i18n/es';

const v = es.validation;

/** Employee form (Empleados). The account link has its own control (users.manage). */
export const employeeSchema = z.object({
  fullName: z.string().trim().min(1, v.required).max(120, v.maxLength(120)),
  phone: z
    .string()
    .trim()
    .max(30, v.maxLength(30))
    .transform((value) => (value === '' ? null : value)),
  roleId: z.string().min(1, v.required),
  supervisorId: z.string().transform((value) => (value === '' ? null : value)),
  isActive: z.boolean(),
});

export type EmployeeFormInput = z.input<typeof employeeSchema>;
export type EmployeeFormValues = z.output<typeof employeeSchema>;

export function toEmployeeFormInput(employee: Employee | null): EmployeeFormInput {
  return {
    fullName: employee?.fullName ?? '',
    phone: employee?.phone ?? '',
    roleId: employee?.roleId ?? '',
    supervisorId: employee?.supervisorId ?? '',
    isActive: employee?.isActive ?? true,
  };
}
