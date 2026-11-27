import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { Button, Input, Switch, Textarea } from '@/components/ui';
import { RuleError } from '@/data';
import type { Supplier } from '@/domain';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import {
  supplierSchema,
  toSupplierFormInput,
  type SupplierFormInput,
  type SupplierFormValues,
} from './schemas';

interface SupplierFormProps {
  supplier: Supplier | null;
  submitLabel: string;
  readOnly?: boolean;
  onSubmit: (values: SupplierFormValues) => Promise<void>;
  onCancel?: () => void;
}

/** Name (unique ignoring case), NIT, phone, email, notes and state. */
export function SupplierForm({
  supplier,
  submitLabel,
  readOnly = false,
  onSubmit,
  onCancel,
}: SupplierFormProps) {
  const t = es.suppliers;
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SupplierFormInput, unknown, SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues: toSupplierFormInput(supplier),
  });

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      if (error instanceof RuleError && error.code === 'duplicate') {
        setError('name', { message: es.errors.rule.duplicate });
      } else {
        setError('root', { message: errorMessage(error) });
      }
    }
  });

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <fieldset disabled={readOnly} className="contents">
        {!readOnly && <p className="text-sm text-muted">{es.common.requiredHint}</p>}
        <div className="grid gap-5 sm:grid-cols-2">
          <Input
            label={t.fields.name}
            required
            autoComplete="off"
            error={errors.name?.message}
            {...register('name')}
          />
          <Input
            label={t.fields.taxId}
            autoComplete="off"
            error={errors.taxId?.message}
            {...register('taxId')}
          />
          <Input
            label={t.fields.phone}
            type="tel"
            autoComplete="off"
            error={errors.phone?.message}
            {...register('phone')}
          />
          <Input
            label={t.fields.email}
            type="email"
            autoComplete="off"
            error={errors.email?.message}
            {...register('email')}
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
                className="self-start"
              />
            )}
          />
        </div>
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
