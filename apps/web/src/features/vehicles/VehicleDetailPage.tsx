import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { FLEETS_PATH, NEW_DIAGNOSIS_PATH, fleetVehiclesPath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Breadcrumbs,
  Button,
  buttonClasses,
  EmptyState,
  ErrorState,
  Tabs,
  TrashIcon,
  VehicleStatusBadge,
} from '@/components/ui';
import type { Fleet, Vehicle } from '@/domain';
import { DriversTab } from '@/features/drivers/DriversTab';
import { useFleetsWithStats } from '@/features/fleets/api';
import { useMaintenancesByVehicle } from '@/features/maintenances/api';
import { overdueMaintenances } from '@/features/maintenances/maintenance-alerts';
import { MaintenancesTab } from '@/features/maintenances/MaintenancesTab';
import { CompatiblePartsTab } from '@/features/parts/CompatiblePartsTab';
import {
  VehiclePartHistoryTab,
  VehicleWorkOrdersTab,
} from '@/features/workshop/VehicleWorkshopTabs';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { todayIso } from '@/lib/calendar';
import { useVehicle } from './api';
import { CirculationCardPanel } from './CirculationCardPanel';
import { DeleteVehicleDialog } from './DeleteVehicleDialog';
import { EditVehicleModal } from './EditVehicleModal';
import { OverdueAlert } from './OverdueAlert';
import { PlateImagePanel } from './PlateImagePanel';
import { VehicleDetailSkeleton } from './VehicleDetailSkeleton';
import { VehicleInfoCard } from './VehicleInfoCard';
import { VehiclePhotosPanel } from './VehiclePhotosPanel';

export function VehicleDetailPage() {
  const t = es.vehicles.detail;
  const { vehicleId = '' } = useParams();
  const vehicle = useVehicle(vehicleId);
  const fleets = useFleetsWithStats();
  const [tab, setTab] = useVehicleTab();
  const maintenances = useMaintenancesByVehicle(vehicleId);
  const [deleting, setDeleting] = useState(false);
  const canDelete = useCan('vehicles.delete');
  const canDiagnose = useCan('diagnoses.create');

  if (vehicle.isPending || fleets.isPending) return <VehicleDetailSkeleton />;
  if (vehicle.isError || fleets.isError) {
    return (
      <ErrorState
        onRetry={() => {
          void vehicle.refetch();
          void fleets.refetch();
        }}
      />
    );
  }
  if (!vehicle.data) {
    return (
      <EmptyState
        title={es.vehicles.notFoundTitle}
        description={es.vehicles.notFoundDescription}
        action={
          <Link to={FLEETS_PATH} className="text-primary underline underline-offset-4">
            {es.fleets.backToFleets}
          </Link>
        }
      />
    );
  }

  const v = vehicle.data;
  const fleet = fleets.data.find((f) => f.id === v.fleetId);
  const today = todayIso();
  const overdue = overdueMaintenances(maintenances.data ?? [], today);
  const overdueCount = overdue.length;

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[
          { label: es.fleets.title, to: FLEETS_PATH },
          ...(fleet ? [{ label: fleet.name, to: fleetVehiclesPath(fleet.id) }] : []),
          { label: v.plate },
        ]}
      />
      <PageHeader
        title={v.plate}
        badge={<VehicleStatusBadge status={v.status} />}
        description={`${v.internalCode} · ${v.brand} ${v.model} (${v.year})${fleet ? ` · ${fleet.name}` : ''}`}
        actions={
          canDiagnose || canDelete ? (
            <div className="flex flex-wrap gap-2">
              {canDiagnose && (
                <Link
                  to={`${NEW_DIAGNOSIS_PATH}?vehiculo=${v.id}`}
                  className={buttonClasses('secondary')}
                >
                  {es.workshop.diagnoses.newDiagnosis}
                </Link>
              )}
              {canDelete && (
                <Button
                  variant="danger-outline"
                  icon={<TrashIcon />}
                  onClick={() => setDeleting(true)}
                >
                  {t.deleteVehicle}
                </Button>
              )}
            </div>
          ) : undefined
        }
      />

      <OverdueAlert vehicle={v} overdue={overdue} />

      <Tabs
        label={t.tabsLabel}
        value={tab}
        onChange={setTab}
        items={[
          {
            id: 'datos',
            label: t.tabData,
            content: <VehicleDataTab vehicle={v} fleets={fleets.data} />,
          },
          {
            id: 'pilotos',
            label: t.tabDrivers,
            content: <DriversTab vehicle={v} />,
          },
          {
            id: 'mantenimientos',
            label: es.maintenances.tabLabel,
            badge: { count: overdueCount, label: es.maintenances.overdueBadge(overdueCount) },
            content: <MaintenancesTab vehicle={v} />,
          },
          {
            id: 'compatibles',
            label: es.compatibleParts.tabLabel,
            fullLabel: es.compatibleParts.title,
            content: <CompatiblePartsTab vehicle={v} />,
          },
          {
            id: 'ordenes',
            label: es.workshop.vehicleTabs.workOrdersShort,
            fullLabel: es.workshop.vehicleTabs.workOrders,
            content: <VehicleWorkOrdersTab vehicle={v} />,
          },
          {
            id: 'repuestos',
            label: es.workshop.vehicleTabs.partHistoryShort,
            fullLabel: es.workshop.vehicleTabs.partHistory,
            content: <VehiclePartHistoryTab vehicle={v} />,
          },
        ]}
      />

      <DeleteVehicleDialog vehicle={v} open={deleting} onClose={() => setDeleting(false)} />
    </>
  );
}

/**
 * v2: truck photos (left) and "Datos del vehículo" (right) from desktop up; below them the
 * circulation card and the plate photo side by side from tablet up. One column on mobile.
 */
function VehicleDataTab({ vehicle, fleets }: { vehicle: Vehicle; fleets: Fleet[] }) {
  const [editing, setEditing] = useState(false);
  const canEdit = useCan('vehicles.edit');
  return (
    <div className="flex flex-col gap-6">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <VehiclePhotosPanel vehicle={vehicle} />
        <VehicleInfoCard
          vehicle={vehicle}
          fleets={fleets}
          onEdit={canEdit ? () => setEditing(true) : undefined}
        />
      </div>
      <div className="grid items-start gap-6 sm:grid-cols-2">
        <CirculationCardPanel vehicle={vehicle} />
        <PlateImagePanel vehicle={vehicle} />
      </div>
      <EditVehicleModal
        vehicle={vehicle}
        fleets={fleets}
        open={editing}
        onClose={() => setEditing(false)}
      />
    </div>
  );
}

const TABS = ['datos', 'pilotos', 'mantenimientos', 'compatibles', 'ordenes', 'repuestos'] as const;
type VehicleTab = (typeof TABS)[number];

/** Active tab in the URL (?pestana=pilotos), so reload, Back and shared links keep it. */
function useVehicleTab(): [VehicleTab, (tab: string) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get('pestana');
  const tab: VehicleTab = (TABS as readonly string[]).includes(raw ?? '')
    ? (raw as VehicleTab)
    : 'datos';
  const setTab = (next: string) =>
    setParams(
      (prev) => {
        const updated = new URLSearchParams(prev);
        if (next === 'datos') updated.delete('pestana');
        else updated.set('pestana', next);
        return updated;
      },
      { replace: true },
    );
  return [tab, setTab];
}
