import { ConfirmDialog, useToast } from '@/components/ui';
import type { PartWithStats } from '@/domain';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useDeletePart } from './api';

interface DeletePartDialogProps {
  vehicleId: string;
  part: PartWithStats | null;
  onClose: () => void;
}

/** Deletes the part, its attachments and their files. */
export function DeletePartDialog({ vehicleId, part, onClose }: DeletePartDialogProps) {
  const t = es.parts.delete;
  const remove = useDeletePart(vehicleId);
  const toast = useToast();

  return (
    <ConfirmDialog
      open={part !== null}
      title={part ? t.title(part.name) : ''}
      message={t.message(part?.attachmentCount ?? 0)}
      confirmLabel={es.common.delete}
      destructive
      loading={remove.isPending}
      onCancel={onClose}
      onConfirm={() => {
        if (!part) return;
        remove.mutate(part.id, {
          onSuccess: () => {
            toast.show(t.done(part.name), 'success');
            onClose();
          },
          onError: (error) => toast.show(errorMessage(error), 'error'),
        });
      }}
    />
  );
}
