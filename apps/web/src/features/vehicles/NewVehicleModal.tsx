import { useNavigate } from 'react-router';
import { vehiclePath } from '@/app/paths';
import { Modal, useToast } from '@/components/ui';
import type { Fleet } from '@/domain';
import { es } from '@/i18n/es';
import { useCreateVehicle } from './api';
import { VehicleForm } from './VehicleForm';

interface NewVehicleModalProps {
  open: boolean;
  onClose: () => void;
  fleets: Fleet[];
  defaultFleetId: string;
}

/** Creates a vehicle and opens its record, where the circulation card can be uploaded. */
export function NewVehicleModal({ open, onClose, fleets, defaultFleetId }: NewVehicleModalProps) {
  const create = useCreateVehicle();
  const toast = useToast();
  const navigate = useNavigate();

  return (
    <Modal open={open} onClose={onClose} title={es.vehicles.form.createTitle} size="lg">
      {open && (
        <VehicleForm
          vehicle={null}
          fleets={fleets}
          defaultFleetId={defaultFleetId}
          submitLabel={es.common.create}
          onCancel={onClose}
          onSubmit={async (values) => {
            const vehicle = await create.mutateAsync(values);
            toast.show(es.vehicles.form.created(vehicle.plate), 'success');
            onClose();
            navigate(vehiclePath(vehicle.id));
          }}
        />
      )}
    </Modal>
  );
}
