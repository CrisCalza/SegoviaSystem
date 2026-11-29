import { useState } from 'react';
import { useNavigate } from 'react-router';
import { fleetVehiclesPath } from '@/app/paths';
import { ConfirmDialog, useToast } from '@/components/ui';
import { RuleError } from '@/data';
import type { Vehicle } from '@/domain';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useDeleteVehicle, useUpdateVehicle } from './api';

interface DeleteVehicleDialogProps {
  vehicle: Vehicle;
  open: boolean;
  onClose: () => void;
}

/**
 * Warns that maintenances and every vehicle file go too; then returns to the fleet list. A
 * vehicle with work orders, diagnoses or purchases is kept (process 7): the dialog explains why
 * and offers "Marcar como fuera de servicio" instead.
 */
export function DeleteVehicleDialog({ vehicle, open, onClose }: DeleteVehicleDialogProps) {
  const t = es.vehicles.detail;
  const remove = useDeleteVehicle();
  const update = useUpdateVehicle();
  const canEdit = useCan('vehicles.edit');
  const toast = useToast();
  const navigate = useNavigate();
  const [hasHistory, setHasHistory] = useState(false);
  const closeAll = () => {
    setHasHistory(false);
    onClose();
  };

  return (
    <>
      <ConfirmDialog
        open={open && !hasHistory}
        title={t.deleteTitle(vehicle.plate)}
        message={t.deleteMessage}
        confirmLabel={es.common.delete}
        destructive
        loading={remove.isPending}
        onCancel={closeAll}
        onConfirm={() =>
          remove.mutate(vehicle.id, {
            onSuccess: () => {
              toast.show(t.deleted(vehicle.plate), 'success');
              navigate(fleetVehiclesPath(vehicle.fleetId), { replace: true });
            },
            onError: (error) => {
              if (error instanceof RuleError && error.code === 'vehicle_has_history') {
                setHasHistory(true);
              } else {
                toast.show(errorMessage(error), 'error');
              }
            },
          })
        }
      />
      <ConfirmDialog
        open={open && hasHistory}
        title={t.keepTitle(vehicle.plate)}
        message={canEdit && vehicle.status !== 'out_of_service' ? t.keepMessage : t.keepOnly}
        confirmLabel={
          canEdit && vehicle.status !== 'out_of_service' ? t.markOutOfService : es.common.close
        }
        loading={update.isPending}
        onCancel={closeAll}
        onConfirm={() => {
          if (!canEdit || vehicle.status === 'out_of_service') return closeAll();
          update.mutate(
            { id: vehicle.id, input: { status: 'out_of_service' } },
            {
              onSuccess: () => {
                toast.show(t.markedOutOfService(vehicle.plate), 'success');
                closeAll();
              },
              onError: (error) => toast.show(errorMessage(error), 'error'),
            },
          );
        }}
      />
    </>
  );
}
