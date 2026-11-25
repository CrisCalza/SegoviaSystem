import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button, Input, Modal, Textarea } from '@/components/ui';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import type { CatalogConfig } from './catalog-config';

interface CatalogFormModalProps {
  open: boolean;
  title: string;
  config: CatalogConfig;
  initial: Record<string, string>;
  submitLabel: string;
  onClose: () => void;
  /** Persists the validated values; throw to show the error in the form. */
  onSubmit: (values: Record<string, unknown>) => Promise<void>;
}

/** Add / edit one catalog row. Fields and rules come from catalog-config.ts (zod). */
export function CatalogFormModal(props: CatalogFormModalProps) {
  return (
    <Modal open={props.open} onClose={props.onClose} title={props.title}>
      {props.open && <CatalogForm {...props} />}
    </Modal>
  );
}

function CatalogForm({ config, initial, submitLabel, onClose, onSubmit }: CatalogFormModalProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Record<string, string>, unknown, Record<string, unknown>>({
    resolver: zodResolver(config.schema),
    defaultValues: initial,
  });

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
      onClose();
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <p className="text-sm text-muted">{es.common.requiredHint}</p>
      {config.fields.map((field) => {
        const message = errors[field.name]?.message;
        const error = typeof message === 'string' ? message : undefined;
        return field.multiline ? (
          <Textarea
            key={field.name}
            label={field.label}
            rows={3}
            required={field.required}
            hint={field.hint}
            error={error}
            {...register(field.name)}
          />
        ) : (
          <Input
            key={field.name}
            label={field.label}
            required={field.required}
            hint={field.hint}
            autoComplete="off"
            inputMode={field.numeric ? 'numeric' : undefined}
            error={error}
            {...register(field.name)}
          />
        );
      })}
      {errors.root?.message && (
        <p role="alert" className="text-sm text-danger">
          {errors.root.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3 max-sm:[&>*]:flex-1">
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
          {es.common.cancel}
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
