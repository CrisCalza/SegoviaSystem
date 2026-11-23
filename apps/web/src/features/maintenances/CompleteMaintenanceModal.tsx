import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button, Input, Modal, Textarea, useToast } from '@/components/ui';
import type { Maintenance, Vehicle } from '@/domain';
import { es } from '@/i18n/es';
import { parseIsoDate, todayIso } from '@/lib/calendar';
import { errorMessage } from '@/lib/error-message';
import { formatDate, formatKm } from '@/lib/format';
import { useCompleteMaintenance } from './api';
import { nextOccurrenceDate } from './dates';
import { createCompleteSchema, type CompleteFormInput, type CompleteFormValues } from './schemas';

interface CompleteMaintenanceModalProps {
  vehicle: Vehicle;
  /** Scheduled maintenance to mark as done; null closes the modal. */
  maintenance: Maintenance | null;
  onClose: () => void;
}

export function CompleteMaintenanceModal({
  vehicle,
  maintenance,
  onClose,
}: CompleteMaintenanceModalProps) {
  return (
    <Modal
      open={maintenance !== null}
      onClose={onClose}
      title={es.maintenances.complete.title}
      description={
        maintenance ? `${maintenance.title} · ${formatDate(maintenance.scheduledOn)}` : undefined
      }
    >
      {maintenance && (
        <CompleteForm
          key={maintenance.id}
          vehicle={vehicle}
          maintenance={maintenance}
          onDone={onClose}
        />
      )}
    </Modal>
  );
}

function CompleteForm({
  vehicle,
  maintenance,
  onDone,
}: {
  vehicle: Vehicle;
  maintenance: Maintenance;
  onDone: () => void;
}) {
  const t = es.maintenances.complete;
  const toast = useToast();
  const complete = useCompleteMaintenance();
  const today = todayIso();
  const schema = useMemo(() => createCompleteSchema(today), [today]);

  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CompleteFormInput, unknown, CompleteFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { completedOn: today, mileageKm: '', costUsd: '', completionNotes: '' },
  });

  // Preview of the next date while the user edits "Fecha realizada".
  const completedOn = useWatch({ control, name: 'completedOn' });
  const nextPreview =
    maintenance.recurrence && parseIsoDate(completedOn)
      ? nextOccurrenceDate(maintenance, completedOn)
      : null;

  const submit = handleSubmit(async (values) => {
    try {
      const result = await complete.mutateAsync({ maintenance, input: values });
      toast.show(t.done, 'success');
      if (result.next) toast.show(t.nextScheduled(formatDate(result.next.scheduledOn)), 'info');
      if (result.odometer) {
        toast.show(
          t.odometerUpdated(formatKm(result.odometer.previousKm), formatKm(result.odometer.newKm)),
          'info',
        );
      }
      onDone();
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label={t.completedOn}
          type="date"
          required
          max={today}
          error={errors.completedOn?.message}
          {...register('completedOn')}
        />
        <Input
          label={t.mileageKm}
          inputMode="numeric"
          hint={t.currentOdometer(formatKm(vehicle.mileageKm))}
          error={errors.mileageKm?.message}
          {...register('mileageKm')}
        />
        <Input
          label={t.cost}
          inputMode="decimal"
          placeholder="0.00"
          error={errors.costUsd?.message}
          {...register('costUsd')}
        />
        <Textarea
          label={t.notes}
          rows={2}
          className="sm:col-span-2"
          error={errors.completionNotes?.message}
          {...register('completionNotes')}
        />
      </div>
      {nextPreview && (
        <p role="status" className="rounded-control bg-accent/12 px-3 py-2.5 text-sm text-fg">
          {t.repeatsHint(formatDate(nextPreview))}
        </p>
      )}
      {errors.root?.message && (
        <p role="alert" className="text-sm text-danger-text">
          {errors.root.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3 max-sm:[&>*]:flex-1">
        <Button variant="secondary" onClick={onDone} disabled={isSubmitting}>
          {es.common.cancel}
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {t.submit}
        </Button>
      </div>
    </form>
  );
}
