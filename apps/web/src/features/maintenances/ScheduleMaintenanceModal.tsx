import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button, Input, Modal, Select, Textarea, useToast } from '@/components/ui';
import type { Maintenance } from '@/domain';
import { es } from '@/i18n/es';
import { useMaintenanceTypes } from '@/features/catalogs/api';
import { errorMessage } from '@/lib/error-message';
import { formatDate } from '@/lib/format';
import { useCreateMaintenance, useUpdateMaintenance } from './api';
import {
  MAX_REPEAT_MONTHS,
  NO_REPEAT,
  scheduleSchema,
  toScheduleFormInput,
  type ScheduleFormInput,
  type ScheduleFormValues,
} from './schemas';

const REPEAT_OPTIONS = [
  { value: NO_REPEAT, label: es.maintenances.form.noRepeat },
  ...Array.from({ length: MAX_REPEAT_MONTHS }, (_, i) => ({
    value: String(i + 1),
    label: es.maintenances.form.everyMonths(i + 1),
  })),
];

interface ScheduleMaintenanceModalProps {
  open: boolean;
  vehicleId: string;
  /** Scheduled maintenance to edit; null to schedule a new one. */
  maintenance: Maintenance | null;
  onClose: () => void;
}

export function ScheduleMaintenanceModal({
  open,
  vehicleId,
  maintenance,
  onClose,
}: ScheduleMaintenanceModalProps) {
  const t = es.maintenances.form;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={maintenance ? t.editTitle : t.createTitle}
      size="lg"
    >
      {open && (
        <ScheduleForm
          key={maintenance?.id ?? 'new'}
          vehicleId={vehicleId}
          maintenance={maintenance}
          onDone={onClose}
        />
      )}
    </Modal>
  );
}

function ScheduleForm({
  vehicleId,
  maintenance,
  onDone,
}: {
  vehicleId: string;
  maintenance: Maintenance | null;
  onDone: () => void;
}) {
  const t = es.maintenances.form;
  const toast = useToast();
  const create = useCreateMaintenance();
  const update = useUpdateMaintenance();
  const types = useMaintenanceTypes();

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ScheduleFormInput, unknown, ScheduleFormValues>({
    resolver: zodResolver(scheduleSchema),
    defaultValues: toScheduleFormInput(maintenance),
  });

  const submit = handleSubmit(async ({ repeat, ...values }) => {
    const input = { ...values, recurrence: repeat };
    try {
      if (maintenance) {
        await update.mutateAsync({ id: maintenance.id, input });
        toast.show(t.updated, 'success');
      } else {
        const created = await create.mutateAsync({ ...input, vehicleId });
        toast.show(t.created(formatDate(created.scheduledOn)), 'success');
      }
      onDone();
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <p className="text-sm text-muted">{es.common.requiredHint}</p>
      <div className="grid gap-5 sm:grid-cols-2">
        <Select
          label={t.type}
          placeholder={t.noType}
          hint={t.typeHint}
          className="sm:col-span-2"
          options={(types.data ?? [])
            .filter((x) => x.isActive || x.id === maintenance?.maintenanceTypeId)
            .map((x) => ({ value: x.id, label: x.name }))}
          {...register('maintenanceTypeId', {
            // Process 2: the type proposes the title and the repetition.
            onChange: (e: { target: { value: string } }) => {
              const type = types.data?.find((x) => x.id === e.target.value);
              if (!type) return;
              const previous = types.data?.find((x) => x.name === getValues('title'));
              if (!getValues('title') || previous) setValue('title', type.name);
              if (type.frequencyMonths) setValue('repeat', String(type.frequencyMonths));
            },
          })}
        />
        <Input
          label={t.title}
          required
          placeholder={t.titlePlaceholder}
          className="sm:col-span-2"
          error={errors.title?.message}
          {...register('title')}
        />
        <Input
          label={t.scheduledOn}
          type="date"
          required
          error={errors.scheduledOn?.message}
          {...register('scheduledOn')}
        />
        <Select
          label={t.repeat}
          options={REPEAT_OPTIONS}
          error={errors.repeat?.message}
          {...register('repeat')}
        />
        <Textarea
          label={t.description}
          rows={2}
          className="sm:col-span-2"
          error={errors.description?.message}
          {...register('description')}
        />
        <Textarea
          label={t.notes}
          rows={2}
          className="sm:col-span-2"
          error={errors.notes?.message}
          {...register('notes')}
        />
      </div>
      {errors.root?.message && (
        <p role="alert" className="text-sm text-danger">
          {errors.root.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3 max-sm:[&>*]:flex-1">
        <Button variant="secondary" onClick={onDone} disabled={isSubmitting}>
          {es.common.cancel}
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {maintenance ? es.common.saveChanges : t.createTitle}
        </Button>
      </div>
    </form>
  );
}
