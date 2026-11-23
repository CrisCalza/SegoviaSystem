import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button, Input, Modal, Textarea, useToast } from '@/components/ui';
import type { Part } from '@/domain';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { formatUsd } from '@/lib/format';
import { useCreatePart, useUpdatePart, useUploadPartAttachment } from './api';
import type { PendingUpload } from './attachment-uploads';
import { AttachmentsField } from './AttachmentsField';
import { lineTotalUsd } from './part-totals';
import { toPartFormInput } from './form-values';
import { partFormSchema, type PartFormInput, type PartFormValues } from './schemas';

interface PartFormModalProps {
  open: boolean;
  vehicleId: string;
  /** Part to edit; null to create. Render with a fresh `key` per opening. */
  part: Part | null;
  onClose: () => void;
}

/**
 * Create / edit a part with attachments. Saving stores the part first, then uploads the
 * pending files one by one. If an upload fails the part is already saved: the form switches to
 * editing it and the failed file can be retried or discarded.
 */
export function PartFormModal({ open, vehicleId, part, onClose }: PartFormModalProps) {
  const t = es.parts.form;
  const [saved, setSaved] = useState<Part | null>(part);
  return (
    <Modal open={open} onClose={onClose} title={saved ? t.editTitle : t.createTitle} size="lg">
      {open && <PartForm vehicleId={vehicleId} saved={saved} onSaved={setSaved} onDone={onClose} />}
    </Modal>
  );
}

function PartForm({
  vehicleId,
  saved,
  onSaved,
  onDone,
}: {
  vehicleId: string;
  saved: Part | null;
  onSaved: (part: Part) => void;
  onDone: () => void;
}) {
  const t = es.parts.form;
  const toast = useToast();
  const create = useCreatePart();
  const update = useUpdatePart();
  const upload = useUploadPartAttachment(vehicleId);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [busy, setBusy] = useState(false);
  const [fileErrors, setFileErrors] = useState(0);
  // The first save decides the toast wording even after the form switches to "edit".
  const [isNew] = useState(saved === null);

  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm<PartFormInput, unknown, PartFormValues>({
    resolver: zodResolver(partFormSchema),
    defaultValues: toPartFormInput(saved),
  });

  const patch = (key: string, change: Partial<PendingUpload>) =>
    setPending((list) => list.map((p) => (p.key === key ? { ...p, ...change } : p)));

  /** Uploads one pending file; returns whether it succeeded. */
  async function uploadOne(partId: string, item: PendingUpload): Promise<boolean> {
    patch(item.key, { status: 'uploading', progress: 0, error: null });
    try {
      await upload(partId, item.file, item.kind, (progress) => patch(item.key, { progress }));
      setPending((list) => list.filter((p) => p.key !== item.key));
      return true;
    } catch (error) {
      patch(item.key, { status: 'error', error: errorMessage(error) });
      return false;
    }
  }

  const submit = handleSubmit(async (values) => {
    setBusy(true);
    setFileErrors(0);
    try {
      const part = saved
        ? await update.mutateAsync({ id: saved.id, input: values })
        : await create.mutateAsync({ ...values, vehicleId });
      onSaved(part);

      let failed = 0;
      for (const item of pending) {
        if (!(await uploadOne(part.id, item))) failed += 1;
      }
      if (failed > 0) {
        setFileErrors(failed);
        return;
      }
      toast.show(isNew ? t.created(part.name) : t.updated(part.name), 'success');
      onDone();
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  });

  async function retry(key: string) {
    const item = pending.find((p) => p.key === key);
    if (!saved || !item) return;
    setBusy(true);
    const ok = await uploadOne(saved.id, item);
    setBusy(false);
    if (ok) setFileErrors((n) => Math.max(0, n - 1));
  }

  // Live line total while typing (only when both numbers are valid).
  const [quantity, unitCost] = useWatch({ control, name: ['quantity', 'unitCostUsd'] });
  const parsed = partFormSchema.shape.quantity.safeParse(quantity);
  const parsedCost = partFormSchema.shape.unitCostUsd.safeParse(unitCost);
  const liveTotal =
    parsed.success && parsedCost.success
      ? lineTotalUsd({ quantity: parsed.data, unitCostUsd: parsedCost.data })
      : null;

  const stillFailing = pending.filter((p) => p.status === 'error').length;

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <p className="text-sm text-muted">{es.common.requiredHint}</p>
      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label={t.name}
          required
          placeholder={t.namePlaceholder}
          className="sm:col-span-2"
          error={errors.name?.message}
          {...register('name')}
        />
        <Input
          label={t.partNumber}
          placeholder={t.partNumberPlaceholder}
          autoComplete="off"
          error={errors.partNumber?.message}
          {...register('partNumber')}
        />
        <Input
          label={t.purchasedFrom}
          required
          placeholder={t.purchasedFromPlaceholder}
          error={errors.purchasedFrom?.message}
          {...register('purchasedFrom')}
        />
        <Input
          label={t.purchasedOn}
          type="date"
          error={errors.purchasedOn?.message}
          {...register('purchasedOn')}
        />
        <Input
          label={t.quantity}
          required
          inputMode="decimal"
          error={errors.quantity?.message}
          {...register('quantity')}
        />
        <Input
          label={t.unitCost}
          inputMode="decimal"
          placeholder="0.00"
          error={errors.unitCostUsd?.message}
          {...register('unitCostUsd')}
        />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-muted">{t.lineTotal}</span>
          <output
            aria-label={t.lineTotal}
            className="flex h-control items-center font-display text-xl font-medium tabular-nums"
          >
            {liveTotal === null ? es.common.none : formatUsd(liveTotal)}
          </output>
        </div>
        <Textarea
          label={t.notes}
          rows={3}
          className="sm:col-span-2"
          error={errors.notes?.message}
          {...register('notes')}
        />
        <AttachmentsField
          vehicleId={vehicleId}
          partId={saved?.id ?? null}
          pending={pending}
          onPendingChange={setPending}
          onRetry={(key) => void retry(key)}
          disabled={busy}
        />
      </div>

      {fileErrors > 0 && stillFailing > 0 && (
        <p role="alert" className="rounded-control bg-danger/10 p-3 text-sm text-danger-text">
          {t.savedWithFileErrors(stillFailing)}
        </p>
      )}
      {errors.root?.message && (
        <p role="alert" className="text-sm text-danger-text">
          {errors.root.message}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-3 max-sm:[&>*]:flex-1">
        <Button variant="secondary" onClick={onDone} disabled={busy}>
          {fileErrors > 0 ? es.common.close : es.common.cancel}
        </Button>
        <Button type="submit" loading={busy}>
          {saved ? es.common.saveChanges : es.common.save}
        </Button>
      </div>
    </form>
  );
}
