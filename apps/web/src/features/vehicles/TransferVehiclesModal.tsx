import { useState } from 'react';
import { Button, Modal, Select, useToast } from '@/components/ui';
import type { Fleet } from '@/domain';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useMoveVehiclesToFleet } from './api';

interface TransferVehiclesModalProps {
  open: boolean;
  onClose: () => void;
  /** Called after a successful move (e.g. to clear the selection). */
  onDone: () => void;
  vehicleIds: string[];
  /** The fleet the vehicles are in now (left out of the destinations). */
  currentFleetId: string;
  fleets: Fleet[];
}

/**
 * "Trasladar a otra flota" (process 6): moves the selected vehicles at once, all or none. It is an
 * ordinary edit of the fleet (vehicles.edit).
 */
export function TransferVehiclesModal({
  open,
  onClose,
  onDone,
  vehicleIds,
  currentFleetId,
  fleets,
}: TransferVehiclesModalProps) {
  const t = es.transfer;
  const move = useMoveVehiclesToFleet();
  const toast = useToast();
  const destinations = fleets.filter((f) => f.id !== currentFleetId);
  const [fleetId, setFleetId] = useState('');
  const [error, setError] = useState<string | undefined>();
  const chosen = fleetId || destinations[0]?.id || '';

  function submit() {
    if (!chosen) {
      setError(es.validation.required);
      return;
    }
    const name = fleets.find((f) => f.id === chosen)?.name ?? '';
    move.mutate(
      { vehicleIds, fleetId: chosen },
      {
        onSuccess: () => {
          toast.show(t.done(vehicleIds.length, name), 'success');
          setFleetId('');
          onDone();
          onClose();
        },
        onError: (e) => toast.show(errorMessage(e), 'error'),
      },
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t.title}
      description={t.message(vehicleIds.length)}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={move.isPending}>
            {es.common.cancel}
          </Button>
          <Button onClick={submit} loading={move.isPending} disabled={destinations.length === 0}>
            {t.confirm}
          </Button>
        </>
      }
    >
      <Select
        label={t.fleetLabel}
        required
        value={chosen}
        error={error}
        options={destinations.map((f) => ({ value: f.id, label: f.name }))}
        onChange={(e) => {
          setFleetId(e.target.value);
          setError(undefined);
        }}
      />
    </Modal>
  );
}
