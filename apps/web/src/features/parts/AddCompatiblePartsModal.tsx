import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button, Input, Modal, useToast } from '@/components/ui';
import { foldText, type Part } from '@/domain';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useAddCompatibilityBatch, useParts } from './api';
import {
  compatibilityBatchSchema,
  type CompatibilityBatchInput,
  type CompatibilityBatchValues,
} from './schemas';

interface AddCompatiblePartsModalProps {
  open: boolean;
  onClose: () => void;
  vehicleModelId: string;
  /** "Isuzu NPR". */
  modelName: string;
  vehicleYear: number | null;
  /** Already compatible with the model (any years): not offered again. */
  excludedPartIds: ReadonlySet<string>;
}

/**
 * Ficha → Compatibles → Agregar: search the active catalog, tick several parts, optional years
 * (empty = every year, or the vehicle's year) and a summary of the effect before confirming.
 */
export function AddCompatiblePartsModal(props: AddCompatiblePartsModalProps) {
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={es.compatibleParts.dialog.title}
      description={es.compatibleParts.dialog.description(props.modelName)}
      size="lg"
    >
      {/* Mounted only while open, so every opening starts clean. */}
      {props.open && <AddCompatiblePartsForm {...props} />}
    </Modal>
  );
}

function AddCompatiblePartsForm({
  onClose,
  vehicleModelId,
  modelName,
  vehicleYear,
  excludedPartIds,
}: AddCompatiblePartsModalProps) {
  const t = es.compatibleParts.dialog;
  const formId = useId();
  const listId = useId();
  const toast = useToast();
  const parts = useParts();
  const add = useAddCompatibilityBatch();
  const [search, setSearch] = useState('');
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<CompatibilityBatchInput, unknown, CompatibilityBatchValues>({
    resolver: zodResolver(compatibilityBatchSchema),
    defaultValues: { partIds: [], yearFrom: '', yearTo: '' },
  });
  const selected = useWatch({ control, name: 'partIds' });
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const available: Part[] = useMemo(
    () => (parts.data ?? []).filter((p) => p.isActive && !excludedPartIds.has(p.id)),
    [parts.data, excludedPartIds],
  );
  const shown = useMemo(() => {
    const terms = foldText(search).split(/\s+/).filter(Boolean);
    return available.filter((p) =>
      terms.every((term) => foldText(`${p.internalCode} ${p.name}`).includes(term)),
    );
  }, [available, search]);

  const toggle = (id: string) =>
    setValue(
      'partIds',
      selectedSet.has(id) ? selected.filter((x) => x !== id) : [...selected, id],
      { shouldValidate: errors.partIds !== undefined },
    );

  const applyVehicleYear = () => {
    if (vehicleYear === null) return;
    setValue('yearFrom', String(vehicleYear), { shouldValidate: true });
    setValue('yearTo', String(vehicleYear), { shouldValidate: true });
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await add.mutateAsync({ vehicleModelId, ...values });
      toast.show(es.compatibleParts.added(result.added, result.skipped), 'success');
      onClose();
    } catch (error) {
      toast.show(errorMessage(error), 'error');
    }
  });

  return (
    <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      <Input
        label={t.searchLabel}
        type="search"
        placeholder={es.compatibleParts.searchPlaceholder}
        autoComplete="off"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        aria-controls={listId}
      />

      <fieldset className="min-w-0">
        <legend className="mb-2 flex w-full flex-wrap items-baseline justify-between gap-2 text-sm font-medium">
          <span>{t.listLabel}</span>
          <span className="font-normal text-muted" aria-live="polite">
            {t.selected(selected.length)}
          </span>
        </legend>
        {parts.isPending ? null : available.length === 0 ? (
          <p className="rounded-control bg-surface p-4 text-sm text-muted">{t.noneLeft}</p>
        ) : shown.length === 0 ? (
          <p className="rounded-control bg-surface p-4 text-sm text-muted">{t.noMatches}</p>
        ) : (
          <ul
            id={listId}
            className="max-h-72 overflow-y-auto rounded-control border border-border"
            aria-describedby={errors.partIds ? `${formId}-parts-error` : undefined}
          >
            {shown.map((p) => (
              <li key={p.id} className="border-b border-border last:border-b-0">
                <label className="flex min-h-touch cursor-pointer items-center gap-3 px-3 py-2 hover:bg-surface">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 cursor-pointer accent-primary"
                    checked={selectedSet.has(p.id)}
                    onChange={() => toggle(p.id)}
                  />
                  <span className="min-w-0">
                    <span className="font-semibold">{p.internalCode}</span>
                    <span className="text-muted"> · {p.name}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {errors.partIds?.message && (
          <p id={`${formId}-parts-error`} role="alert" className="mt-2 text-sm text-danger">
            {errors.partIds.message}
          </p>
        )}
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="mb-1 text-sm font-medium">{t.yearsLegend}</legend>
        <p className="mb-3 text-sm text-muted">{t.yearsHint}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t.yearFrom}
            inputMode="numeric"
            autoComplete="off"
            error={errors.yearFrom?.message}
            {...register('yearFrom')}
          />
          <Input
            label={t.yearTo}
            inputMode="numeric"
            autoComplete="off"
            error={errors.yearTo?.message}
            {...register('yearTo')}
          />
        </div>
        {vehicleYear !== null && (
          <Button variant="secondary" className="mt-3" onClick={applyVehicleYear}>
            {t.useVehicleYear(vehicleYear)}
          </Button>
        )}
      </fieldset>

      {selected.length > 0 && (
        <p role="status" className="rounded-control bg-primary-tint p-4 text-sm text-fg">
          {t.summary(selected.length, modelName)}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={add.isPending}>
          {t.cancel}
        </Button>
        <Button type="submit" loading={add.isPending}>
          {t.confirm(selected.length)}
        </Button>
      </div>
    </form>
  );
}
