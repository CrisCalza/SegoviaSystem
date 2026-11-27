import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { Button, Input, Select, Switch, Textarea } from '@/components/ui';
import { RuleError } from '@/data';
import type { Part, PartCategory, UnitOfMeasure } from '@/domain';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { partSchema, toPartFormInput, type PartFormInput, type PartFormValues } from './schemas';

interface PartFormProps {
  part: Part | null;
  categories: PartCategory[];
  units: UnitOfMeasure[];
  submitLabel: string;
  /** Read-only view for roles without parts.edit. */
  readOnly?: boolean;
  onSubmit: (values: PartFormValues) => Promise<void>;
  onCancel?: () => void;
}

/** Internal code, name, category, unit, minimum stock, notes and state. */
export function PartForm({
  part,
  categories,
  units,
  submitLabel,
  readOnly = false,
  onSubmit,
  onCancel,
}: PartFormProps) {
  const t = es.parts;
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PartFormInput, unknown, PartFormValues>({
    resolver: zodResolver(partSchema),
    defaultValues: toPartFormInput(part),
  });

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      if (error instanceof RuleError && error.code === 'duplicate') {
        setError('internalCode', { message: t.codeTaken(values.internalCode.toUpperCase()) });
      } else {
        setError('root', { message: errorMessage(error) });
      }
    }
  });

  const activeOrCurrent = <T extends { id: string }>(rows: T[], current: string | undefined) =>
    rows.filter((r) => !('isActive' in r) || r.isActive !== false || r.id === current);

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <fieldset disabled={readOnly} className="contents">
        {!readOnly && <p className="text-sm text-muted">{es.common.requiredHint}</p>}
        <div className="grid gap-5 sm:grid-cols-2">
          <Input
            label={t.fields.internalCode}
            required
            autoComplete="off"
            hint={t.fields.internalCodeHint}
            error={errors.internalCode?.message}
            {...register('internalCode')}
          />
          <Input
            label={t.fields.name}
            required
            autoComplete="off"
            error={errors.name?.message}
            {...register('name')}
          />
          <Select
            label={t.fields.category}
            required
            placeholder={es.vehicles.select}
            options={activeOrCurrent(categories, part?.categoryId).map((c) => ({
              value: c.id,
              label: c.name,
            }))}
            error={errors.categoryId?.message}
            {...register('categoryId')}
          />
          <Select
            label={t.fields.unit}
            required
            placeholder={es.vehicles.select}
            options={units.map((u) => ({ value: u.id, label: `${u.name} (${u.code})` }))}
            error={errors.unitId?.message}
            {...register('unitId')}
          />
          <Input
            label={t.fields.minStock}
            required
            inputMode="decimal"
            autoComplete="off"
            error={errors.minStock?.message}
            {...register('minStock')}
          />
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <Switch
                label={t.fields.isActive}
                checked={field.value}
                onChange={field.onChange}
                disabled={readOnly}
                className="self-end"
              />
            )}
          />
        </div>
        <Textarea
          label={t.fields.description}
          rows={2}
          error={errors.description?.message}
          {...register('description')}
        />
        <Textarea
          label={t.fields.notes}
          rows={2}
          error={errors.notes?.message}
          {...register('notes')}
        />
      </fieldset>
      {errors.root?.message && (
        <p role="alert" className="text-sm text-danger">
          {errors.root.message}
        </p>
      )}
      {!readOnly && (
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
      )}
    </form>
  );
}
