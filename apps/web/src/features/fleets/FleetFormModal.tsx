import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { Button, Input, Modal, Textarea, useToast } from '@/components/ui';
import type { Fleet } from '@/domain';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useCreateFleet, useUpdateFleet } from './api';
import { fleetFormSchema, type FleetFormInput, type FleetFormValues } from './schemas';

interface FleetFormModalProps {
  open: boolean;
  /** When given, the modal edits this fleet; otherwise it creates a new one. */
  fleet?: Fleet | null;
  onClose: () => void;
}

export function FleetFormModal({ open, fleet, onClose }: FleetFormModalProps) {
  const t = es.fleets.form;
  return (
    <Modal open={open} onClose={onClose} title={fleet ? t.editTitle : t.createTitle}>
      {/* Keyed so the form resets every time it opens or the target fleet changes. */}
      {open && <FleetForm key={fleet?.id ?? 'new'} fleet={fleet ?? null} onDone={onClose} />}
    </Modal>
  );
}

function FleetForm({ fleet, onDone }: { fleet: Fleet | null; onDone: () => void }) {
  const t = es.fleets.form;
  const formId = useId();
  const toast = useToast();
  const create = useCreateFleet();
  const update = useUpdateFleet();
  const mutation = fleet ? update : create;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FleetFormInput, unknown, FleetFormValues>({
    resolver: zodResolver(fleetFormSchema),
    defaultValues: {
      name: fleet?.name ?? '',
      ownerName: fleet?.ownerName ?? '',
      description: fleet?.description ?? '',
    },
  });

  const onSubmit = handleSubmit((values) => {
    const onSuccess = () => {
      toast.show(fleet ? t.updated(values.name) : t.created(values.name), 'success');
      onDone();
    };
    if (fleet) update.mutate({ id: fleet.id, input: values }, { onSuccess });
    else create.mutate(values, { onSuccess });
  });

  return (
    <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      <p className="text-sm text-muted">{es.common.requiredHint}</p>
      <Input
        label={t.name}
        required
        placeholder={t.namePlaceholder}
        autoComplete="off"
        error={errors.name?.message}
        {...register('name')}
      />
      <Input
        label={t.ownerName}
        required
        placeholder={t.ownerPlaceholder}
        autoComplete="organization"
        error={errors.ownerName?.message}
        {...register('ownerName')}
      />
      <Textarea
        label={t.description}
        rows={3}
        error={errors.description?.message}
        {...register('description')}
      />
      {mutation.error && (
        <p role="alert" className="text-sm text-danger-text">
          {errorMessage(mutation.error)}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3 max-sm:[&>*]:flex-1">
        <Button variant="secondary" onClick={onDone} disabled={mutation.isPending}>
          {es.common.cancel}
        </Button>
        <Button type="submit" loading={mutation.isPending}>
          {fleet ? es.common.saveChanges : es.common.create}
        </Button>
      </div>
    </form>
  );
}
