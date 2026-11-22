import { Button, ConfirmDialog, Modal, useToast } from '@/components/ui';
import { FleetHasVehiclesError } from '@/data';
import type { FleetWithStats } from '@/domain';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useDeleteFleet } from './api';

interface DeleteFleetDialogProps {
  fleet: FleetWithStats | null;
  onClose: () => void;
}

/**
 * Fleets with vehicles cannot be deleted: in that case it explains why instead of asking to confirm.
 * The repository enforces the same rule, so a stale count still ends in the explanation.
 */
export function DeleteFleetDialog({ fleet, onClose }: DeleteFleetDialogProps) {
  const t = es.fleets.delete;
  const toast = useToast();
  const remove = useDeleteFleet();

  const blockedCount =
    remove.error instanceof FleetHasVehiclesError
      ? remove.error.vehicleCount
      : (fleet?.vehicleCount ?? 0);

  const close = () => {
    remove.reset();
    onClose();
  };

  if (fleet && blockedCount > 0) {
    return (
      <Modal
        open
        onClose={close}
        role="alertdialog"
        title={t.blockedTitle}
        description={t.blockedMessage(fleet.name, blockedCount)}
        footer={<Button onClick={close}>{es.common.understood}</Button>}
      />
    );
  }

  return (
    <>
      <ConfirmDialog
        open={fleet !== null}
        title={fleet ? t.title(fleet.name) : ''}
        message={t.message}
        confirmLabel={es.common.delete}
        destructive
        loading={remove.isPending}
        onCancel={close}
        onConfirm={() => {
          if (!fleet) return;
          remove.mutate(fleet.id, {
            onSuccess: () => {
              toast.show(t.done(fleet.name), 'success');
              close();
            },
            onError: (error) => {
              if (!(error instanceof FleetHasVehiclesError))
                toast.show(errorMessage(error), 'error');
            },
          });
        }}
      />
    </>
  );
}
