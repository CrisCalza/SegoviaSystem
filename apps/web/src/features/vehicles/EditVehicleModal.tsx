import { Modal, useToast } from '@/components/ui';
import type { Fleet, Vehicle } from '@/domain';
import { es } from '@/i18n/es';
import { useUpdateVehicle } from './api';
import { VehicleForm } from './VehicleForm';

interface EditVehicleModalProps {
  vehicle: Vehicle;
  fleets: Fleet[];
  open: boolean;
  onClose: () => void;
}

/** "Editar datos": the same VehicleForm as before, now in a window opened from the record. */
export function EditVehicleModal({ vehicle, fleets, open, onClose }: EditVehicleModalProps) {
  const t = es.vehicles.detail;
  const update = useUpdateVehicle();
  const toast = useToast();

  return (
    <Modal open={open} onClose={onClose} title={t.editTitle} size="lg">
      {open && (
        <VehicleForm
          vehicle={vehicle}
          fleets={fleets}
          submitLabel={es.common.saveChanges}
          onCancel={onClose}
          onSubmit={async (values) => {
            const saved = await update.mutateAsync({ id: vehicle.id, input: values });
            const moved = saved.fleetId !== vehicle.fleetId;
            const fleetName = fleets.find((f) => f.id === saved.fleetId)?.name ?? '';
            toast.show(moved ? t.movedFleet(fleetName) : t.saved, 'success');
            onClose();
          }}
        />
      )}
    </Modal>
  );
}
