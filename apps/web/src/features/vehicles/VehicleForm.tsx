import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Button, FormSection, Input, Select, Textarea } from '@/components/ui';
import { DuplicateValueError } from '@/data';
import {
  FUEL_TYPE_LABELS,
  FUEL_TYPES,
  VEHICLE_STATUS_LABELS,
  VEHICLE_STATUSES,
  VEHICLE_TYPE_LABELS,
  VEHICLE_TYPES,
  type Fleet,
  type Vehicle,
} from '@/domain';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useVehicleModels } from '@/features/catalogs/api';
import { useVehicleUniqueness } from './api';
import { toFormInput } from './form-values';
import {
  createVehicleSchema,
  maxVehicleYear,
  MIN_VEHICLE_YEAR,
  type VehicleFormInput,
  type VehicleFormValues,
} from './schemas';

const options = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
  values.map((value) => ({ value, label: labels[value] }));

interface VehicleFormProps {
  /** Vehicle being edited; null to create. */
  vehicle: Vehicle | null;
  fleets: Fleet[];
  defaultFleetId?: string;
  submitLabel: string;
  /** Persists the values. Throw DuplicateValueError to mark the field. */
  onSubmit: (values: VehicleFormValues) => Promise<void>;
  onCancel?: () => void;
  cancelLabel?: string;
}

export function VehicleForm({
  vehicle,
  fleets,
  defaultFleetId,
  submitLabel,
  onSubmit,
  onCancel,
  cancelLabel = es.common.cancel,
}: VehicleFormProps) {
  const f = es.vehicles.fields;
  const s = es.vehicles.formSections;
  const p = es.vehicles.placeholders;
  const v = es.validation;
  const schema = useMemo(() => createVehicleSchema(), []);
  const checkUnique = useVehicleUniqueness();
  const models = useVehicleModels();
  const modelOptions = (models.data ?? []).map((m) => ({
    value: m.id,
    label: `${m.brand} ${m.model}`,
  }));

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<VehicleFormInput, unknown, VehicleFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormInput(vehicle, defaultFleetId),
  });

  const submit = handleSubmit(async (values) => {
    const { plateTaken, codeTaken } = await checkUnique(values, vehicle?.id);
    if (codeTaken) {
      setError(
        'internalCode',
        { message: v.internalCodeTaken(values.internalCode) },
        { shouldFocus: true },
      );
    }
    if (plateTaken) {
      setError('plate', { message: v.plateTaken(values.plate) }, { shouldFocus: !codeTaken });
    }
    if (plateTaken || codeTaken) return;

    try {
      await onSubmit(values);
    } catch (error) {
      if (error instanceof DuplicateValueError) {
        setError(error.field, { message: errorMessage(error) }, { shouldFocus: true });
        return;
      }
      setError('root', { message: errorMessage(error) });
    }
  });

  const fleetOptions = fleets.map((fleet) => ({ value: fleet.id, label: fleet.name }));

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <p className="text-sm text-muted">{es.common.requiredHint}</p>
      <div className="flex flex-col gap-6">
        <FormSection title={s.identification}>
          <Select
            label={f.fleet}
            required
            options={fleetOptions}
            error={errors.fleetId?.message}
            {...register('fleetId')}
          />
          <Select
            label={f.status}
            required
            options={options(VEHICLE_STATUSES, VEHICLE_STATUS_LABELS)}
            error={errors.status?.message}
            {...register('status')}
          />
          <Input
            label={f.internalCode}
            required
            placeholder={p.internalCode}
            autoComplete="off"
            error={errors.internalCode?.message}
            {...register('internalCode')}
          />
          <Input
            label={f.plate}
            required
            placeholder={p.plate}
            autoComplete="off"
            error={errors.plate?.message}
            {...register('plate')}
          />
          <Input
            label={f.vin}
            placeholder={p.vin}
            autoComplete="off"
            className="sm:col-span-2"
            error={errors.vin?.message}
            {...register('vin')}
          />
        </FormSection>
        <FormSection title={s.specs}>
          <Select
            label={f.brandModel}
            required
            placeholder={es.vehicles.select}
            hint={es.vehicles.modelHint}
            options={modelOptions}
            error={errors.modelId?.message}
            {...register('modelId')}
          />
          <Input
            label={f.year}
            required
            type="number"
            inputMode="numeric"
            min={MIN_VEHICLE_YEAR}
            max={maxVehicleYear()}
            error={errors.year?.message}
            {...register('year')}
          />
          <Select
            label={f.type}
            required
            placeholder={es.vehicles.select}
            options={options(VEHICLE_TYPES, VEHICLE_TYPE_LABELS)}
            error={errors.type?.message}
            {...register('type')}
          />
          <Select
            label={f.fuelType}
            required
            placeholder={es.vehicles.select}
            options={options(FUEL_TYPES, FUEL_TYPE_LABELS)}
            error={errors.fuelType?.message}
            {...register('fuelType')}
          />
          <Input
            label={f.color}
            placeholder={p.color}
            error={errors.color?.message}
            {...register('color')}
          />
        </FormSection>
        <FormSection title={s.usage}>
          <Input
            label={f.mileageKm}
            required
            type="number"
            inputMode="numeric"
            min={0}
            error={errors.mileageKm?.message}
            {...register('mileageKm')}
          />
          <Input
            label={f.circulationCardExpiresOn}
            type="date"
            error={errors.circulationCardExpiresOn?.message}
            {...register('circulationCardExpiresOn')}
          />
          <Textarea
            label={f.notes}
            rows={3}
            className="sm:col-span-2"
            error={errors.notes?.message}
            {...register('notes')}
          />
        </FormSection>
      </div>

      {errors.root?.message && (
        <p role="alert" className="text-sm text-danger">
          {errors.root.message}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-3 max-sm:[&>*]:flex-1">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            {cancelLabel}
          </Button>
        ) : (
          vehicle && (
            <Button
              variant="secondary"
              onClick={() => reset(toFormInput(vehicle))}
              disabled={!isDirty || isSubmitting}
            >
              {es.vehicles.detail.discardChanges}
            </Button>
          )
        )}
        <Button type="submit" loading={isSubmitting} disabled={vehicle !== null && !isDirty}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
