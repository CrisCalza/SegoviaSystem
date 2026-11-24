import { useId, type ReactNode } from 'react';
import { Button, Card, EditIcon, PlateTag, VehicleStatusBadge } from '@/components/ui';
import { FUEL_TYPE_LABELS, VEHICLE_TYPE_LABELS, type Fleet, type Vehicle } from '@/domain';
import { es } from '@/i18n/es';
import { formatDate, formatKm } from '@/lib/format';

/** "Datos del vehículo" (v2): the big plate, label / value rows and "Editar datos". */
export function VehicleInfoCard({
  vehicle,
  fleets,
  onEdit,
}: {
  vehicle: Vehicle;
  fleets: Fleet[];
  /** Omitted without vehicles.edit: the button is hidden. */
  onEdit?: () => void;
}) {
  const t = es.vehicles.detail;
  const f = es.vehicles.fields;
  const titleId = useId();
  const fleet = fleets.find((x) => x.id === vehicle.fleetId);
  const notSet = <span className="text-muted">{t.notSet}</span>;

  const rows: Array<[string, ReactNode]> = [
    [f.internalCode, vehicle.internalCode],
    [f.fleet, fleet?.name ?? notSet],
    [f.brand, vehicle.brand],
    [f.model, vehicle.model],
    [f.year, vehicle.year],
    [f.color, vehicle.color ?? notSet],
    [f.type, VEHICLE_TYPE_LABELS[vehicle.type]],
    [f.fuelType, FUEL_TYPE_LABELS[vehicle.fuelType]],
    [f.mileageKm, formatKm(vehicle.mileageKm)],
    [f.status, <VehicleStatusBadge key="status" status={vehicle.status} />],
    [f.vin, vehicle.vin ? <span className="break-all">{vehicle.vin}</span> : notSet],
    [
      f.circulationCardExpiresOn,
      vehicle.circulationCardExpiresOn ? formatDate(vehicle.circulationCardExpiresOn) : notSet,
    ],
  ];

  return (
    <Card as="section" aria-labelledby={titleId} className="flex flex-col gap-4">
      <h2 id={titleId} className="text-section">
        {t.infoTitle}
      </h2>
      <div>
        <PlateTag plate={vehicle.plate} size="lg" />
      </div>
      <dl className="flex flex-col">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border py-2.5 text-sm last:border-0"
          >
            <dt className="text-muted">{label}</dt>
            <dd className="min-w-0 text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {vehicle.notes && (
        <div className="rounded-control bg-canvas p-3 text-sm">
          <p className="mb-1 text-muted">{f.notes}</p>
          <p className="whitespace-pre-line">{vehicle.notes}</p>
        </div>
      )}
      {onEdit && (
        <Button variant="secondary" icon={<EditIcon />} fullWidth onClick={onEdit}>
          {t.editData}
        </Button>
      )}
    </Card>
  );
}
