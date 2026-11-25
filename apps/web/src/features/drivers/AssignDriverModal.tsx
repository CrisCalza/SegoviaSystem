import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Button, Input, Modal, Select, useToast } from '@/components/ui';
import { earliestAssignmentDate, type Employee, type VehicleDriverAssignment } from '@/domain';
import { es } from '@/i18n/es';
import { addDays, todayIso } from '@/lib/calendar';
import { errorMessage } from '@/lib/error-message';
import { formatDate } from '@/lib/format';
import { useAssignDriver } from './api';
import {
  createAssignDriverSchema,
  type AssignDriverFormInput,
  type AssignDriverFormValues,
} from './schemas';

interface AssignDriverModalProps {
  open: boolean;
  onClose: () => void;
  vehicleId: string;
  history: VehicleDriverAssignment[];
  /** Every employee (the active drivers are offered). */
  employees: Employee[];
}

export function AssignDriverModal({
  open,
  onClose,
  vehicleId,
  history,
  employees,
}: AssignDriverModalProps) {
  return (
    <Modal open={open} onClose={onClose} title={es.drivers.assignTitle}>
      {open && (
        <AssignDriverForm
          vehicleId={vehicleId}
          history={history}
          employees={employees}
          onDone={onClose}
        />
      )}
    </Modal>
  );
}

function AssignDriverForm({
  vehicleId,
  history,
  employees,
  onDone,
}: Omit<AssignDriverModalProps, 'open' | 'onClose'> & { onDone: () => void }) {
  const t = es.drivers;
  const toast = useToast();
  const assign = useAssignDriver(vehicleId);
  const today = todayIso();
  const min = earliestAssignmentDate(history, addDays);
  const schema = useMemo(() => createAssignDriverSchema(today, min), [today, min]);
  const current = history.find((a) => a.assignedTo === null) ?? null;
  const nameOf = (id: string) => employees.find((e) => e.id === id)?.fullName ?? '';
  const drivers = employees.filter(
    (e) => e.roleCode === 'driver' && e.isActive && e.id !== current?.employeeId,
  );

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AssignDriverFormInput, unknown, AssignDriverFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { employeeId: '', assignedFrom: today },
  });

  const submit = handleSubmit(async (values) => {
    try {
      await assign.mutateAsync(values);
      toast.show(t.assigned(nameOf(values.employeeId)), 'success');
      onDone();
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      {drivers.length === 0 ? (
        <p className="text-sm text-muted">{t.noDrivers}</p>
      ) : (
        <>
          <p className="text-sm text-muted">{es.common.requiredHint}</p>
          <Select
            label={t.driverLabel}
            required
            placeholder={es.vehicles.select}
            options={drivers.map((d) => ({ value: d.id, label: d.fullName }))}
            error={errors.employeeId?.message}
            {...register('employeeId')}
          />
          <Input
            label={t.fromLabel}
            type="date"
            required
            min={min ?? undefined}
            max={today}
            hint={t.fromHint(min ? formatDate(min) : null, formatDate(today))}
            error={errors.assignedFrom?.message}
            {...register('assignedFrom')}
          />
          {current && (
            <p className="text-sm text-muted">{t.replaceNotice(nameOf(current.employeeId))}</p>
          )}
        </>
      )}
      {errors.root?.message && (
        <p role="alert" className="text-sm text-danger">
          {errors.root.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3 max-sm:[&>*]:flex-1">
        <Button variant="secondary" onClick={onDone} disabled={isSubmitting}>
          {es.common.cancel}
        </Button>
        {drivers.length > 0 && (
          <Button type="submit" loading={isSubmitting}>
            {t.assign}
          </Button>
        )}
      </div>
    </form>
  );
}
