import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { Button, Input, Select, Switch } from '@/components/ui';
import { supervisorCandidates, type Employee, type EmployeeRole } from '@/domain';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import {
  employeeSchema,
  toEmployeeFormInput,
  type EmployeeFormInput,
  type EmployeeFormValues,
} from './schemas';

interface EmployeeFormProps {
  /** Employee being edited; null to create. */
  employee: Employee | null;
  roles: EmployeeRole[];
  employees: Employee[];
  submitLabel: string;
  onSubmit: (values: EmployeeFormValues) => Promise<void>;
  onCancel?: () => void;
}

/**
 * Name, phone, role, supervisor and state. The supervisor picker never offers the employee
 * itself nor anyone who already reports to it, so the form cannot build a cycle; the data layer
 * and the database (employees_prevent_cycle) refuse one anyway.
 */
export function EmployeeForm({
  employee,
  roles,
  employees,
  submitLabel,
  onSubmit,
  onCancel,
}: EmployeeFormProps) {
  const t = es.employees;
  const candidates = supervisorCandidates(employees, employee?.id ?? null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EmployeeFormInput, unknown, EmployeeFormValues>({
    resolver: zodResolver(employeeSchema),
    defaultValues: toEmployeeFormInput(employee),
  });

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <p className="text-sm text-muted">{es.common.requiredHint}</p>
      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label={t.fields.fullName}
          required
          autoComplete="off"
          error={errors.fullName?.message}
          {...register('fullName')}
        />
        <Input
          label={t.fields.phone}
          type="tel"
          autoComplete="off"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <Select
          label={t.fields.role}
          required
          placeholder={es.vehicles.select}
          options={roles.map((r) => ({ value: r.id, label: r.name }))}
          error={errors.roleId?.message}
          {...register('roleId')}
        />
        <Select
          label={t.fields.supervisor}
          placeholder={t.noSupervisor}
          hint={employee ? t.supervisorHint : undefined}
          options={candidates.map((e) => ({ value: e.id, label: e.fullName }))}
          error={errors.supervisorId?.message}
          {...register('supervisorId')}
        />
        <Controller
          control={control}
          name="isActive"
          render={({ field }) => (
            <Switch
              label={t.fields.isActive}
              checked={field.value}
              onChange={field.onChange}
              className="self-start"
            />
          )}
        />
      </div>
      {errors.root?.message && (
        <p role="alert" className="text-sm text-danger">
          {errors.root.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3 max-sm:[&>*]:flex-1">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            {es.common.cancel}
          </Button>
        )}
        <Button type="submit" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
