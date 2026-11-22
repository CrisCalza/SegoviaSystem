import { Link, useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  DueBadge,
  EmptyState,
  Spinner,
  Table,
  VehicleStatusBadge,
  type TableColumn,
} from '@/components/ui';
import { VEHICLE_TYPE_LABELS, type Vehicle } from '@/domain';
import { useFleet } from '@/hooks/useFleets';
import { useVehiclesByFleet } from '@/hooks/useVehicles';
import { formatDate, formatKm } from '@/lib/format';

const columns: TableColumn<Vehicle>[] = [
  { key: 'plate', header: 'Placa', primary: true, render: (v) => v.plate },
  { key: 'type', header: 'Tipo', render: (v) => VEHICLE_TYPE_LABELS[v.type] },
  {
    key: 'model',
    header: 'Marca y modelo',
    hideOnMobile: true,
    render: (v) => `${v.brand} ${v.model} (${v.year})`,
  },
  { key: 'mileage', header: 'Kilometraje', align: 'right', render: (v) => formatKm(v.mileageKm) },
  {
    key: 'card',
    header: 'Tarjeta de circulación',
    render: (v) =>
      v.circulationCardExpiresOn ? (
        <span className="inline-flex flex-wrap items-center justify-end gap-2 sm:justify-start">
          {formatDate(v.circulationCardExpiresOn)}
          <DueBadge dueOn={v.circulationCardExpiresOn} />
        </span>
      ) : (
        '—'
      ),
  },
  { key: 'status', header: 'Estado', render: (v) => <VehicleStatusBadge status={v.status} /> },
];

export function FleetDetailPage() {
  const { fleetId = '' } = useParams();
  const fleet = useFleet(fleetId);
  const vehicles = useVehiclesByFleet(fleetId);

  if (fleet.isPending) return <Spinner size={28} />;
  if (!fleet.data) {
    return (
      <EmptyState
        title="Flota no encontrada"
        action={
          <Link to="/flotas" className="text-accent underline underline-offset-4">
            Volver a flotas
          </Link>
        }
      />
    );
  }

  return (
    <>
      <PageHeader
        eyebrow={
          <Link to="/flotas" className="inline-flex min-h-touch items-center hover:text-fg">
            Flotas
          </Link>
        }
        title={fleet.data.name}
        description="Vehículos de la flota."
      />
      {vehicles.isPending ? (
        <Spinner size={28} />
      ) : (
        <Table
          caption={`Vehículos de ${fleet.data.name}`}
          columns={columns}
          rows={vehicles.data ?? []}
          getRowKey={(v) => v.id}
          empty={<EmptyState title="Sin vehículos" description="Esta flota no tiene vehículos." />}
        />
      )}
    </>
  );
}
