import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button, Card, EmptyState, Input, Select, TrashIcon, useToast } from '@/components/ui';
import type { VehicleModel } from '@/domain';
import { useVehicleModels } from '@/features/catalogs/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { usePartCompatibility, useRemoveCompatibility, useSetCompatibility } from './api';
import {
  compatibilitySchema,
  type CompatibilityFormInput,
  type CompatibilityFormValues,
} from './schemas';

const modelName = (m: VehicleModel | undefined) => (m ? `${m.brand} ${m.model}` : '');

/** Vehicle models that accept the part, with an optional range of years [Supuesto 2]. */
export function CompatibilityPanel({ partId }: { partId: string }) {
  const t = es.parts.compatibility;
  const rows = usePartCompatibility(partId);
  const models = useVehicleModels();
  const set = useSetCompatibility();
  const remove = useRemoveCompatibility();
  const canEdit = useCan('parts.edit');
  const canDelete = useCan('parts.delete');
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CompatibilityFormInput, unknown, CompatibilityFormValues>({
    resolver: zodResolver(compatibilitySchema),
    defaultValues: { vehicleModelId: '', yearFrom: '', yearTo: '' },
  });

  const submit = handleSubmit(async (values) => {
    try {
      await set.mutateAsync({ partId, ...values });
      reset();
    } catch (error) {
      toast.show(errorMessage(error), 'error');
    }
  });

  const byId = new Map((models.data ?? []).map((m) => [m.id, m]));

  return (
    <Card>
      <h2 className="mb-4 font-display text-section">{t.title}</h2>
      {rows.isPending || models.isPending ? null : rows.isError || models.isError ? (
        <p role="alert" className="text-sm text-danger">
          {es.errors.loadTitle}
        </p>
      ) : rows.data.length === 0 ? (
        <EmptyState title={t.empty} />
      ) : (
        <ul className="mb-4 flex flex-col gap-2">
          {rows.data
            .map((c) => ({ ...c, name: modelName(byId.get(c.vehicleModelId)) }))
            .sort((a, b) => a.name.localeCompare(b.name, 'es'))
            .map((c) => (
              <li
                key={c.vehicleModelId}
                className="flex flex-wrap items-center gap-3 rounded-control border border-border p-3"
              >
                <span className="min-w-0 flex-1 font-medium">{c.name}</span>
                <span className="text-sm text-muted">{t.years(c.yearFrom, c.yearTo)}</span>
                {canDelete && (
                  <Button
                    variant="danger-ghost"
                    size="sm"
                    aria-label={t.remove(c.name)}
                    icon={<TrashIcon />}
                    onClick={() =>
                      remove.mutate(
                        { partId, vehicleModelId: c.vehicleModelId },
                        { onError: (error) => toast.show(errorMessage(error), 'error') },
                      )
                    }
                  />
                )}
              </li>
            ))}
        </ul>
      )}
      {canEdit && (
        <form
          noValidate
          onSubmit={submit}
          className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end"
        >
          <Select
            label={t.model}
            placeholder={es.vehicles.select}
            options={(models.data ?? []).map((m) => ({ value: m.id, label: modelName(m) }))}
            error={errors.vehicleModelId?.message}
            {...register('vehicleModelId')}
          />
          <Input
            label={t.yearFrom}
            inputMode="numeric"
            error={errors.yearFrom?.message}
            {...register('yearFrom')}
          />
          <Input
            label={t.yearTo}
            inputMode="numeric"
            error={errors.yearTo?.message}
            {...register('yearTo')}
          />
          <Button type="submit" variant="secondary" loading={isSubmitting}>
            {t.save}
          </Button>
        </form>
      )}
    </Card>
  );
}
