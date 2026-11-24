import { useNavigate } from 'react-router';
import { fleetVehiclesPath } from '@/app/paths';
import { ConfirmDialog, useToast } from '@/components/ui';
import type { Vehicle } from '@/domain';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useDeleteVehicle } from './api';

interface DeleteVehicleDialogProps {
  vehicle: Vehicle;
  open: boolean;
  onClose: () => void;
}

/** Warns that parts, maintenances and every vehicle file go too; then returns to the fleet list. */
export function DeleteVehicleDialog({ vehicle, open, onClose }: DeleteVehicleDialogProps) {
  const t = es.vehicles.detail;
  const remove = useDeleteVehicle();
  const toast = useToast();
  const navigate = useNavigate();

  return (
    <ConfirmDialog
      open={open}
      title={t.deleteTitle(vehicle.plate)}
      message={t.deleteMessage}
      confirmLabel={es.common.delete}
      destructive
      loading={remove.isPending}
      onCancel={onClose}
      onConfirm={() =>
        remove.mutate(vehicle.id, {
          onSuccess: () => {
            toast.show(t.deleted(vehicle.plate), 'success');
            navigate(fleetVehiclesPath(vehicle.fleetId), { replace: true });
          },
          onError: (error) => toast.show(errorMessage(error), 'error'),
        })
      }
    />
  );
}
