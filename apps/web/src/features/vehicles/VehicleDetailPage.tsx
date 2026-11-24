import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { FLEETS_PATH, fleetVehiclesPath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Breadcrumbs,
  Button,
  EmptyState,
  ErrorState,
  GlassPanel,
  LoadingState,
  Tabs,
  TrashIcon,
  useToast,
  VehicleStatusBadge,
} from '@/components/ui';
import type { Fleet, Vehicle } from '@/domain';
import { useFleetsWithStats } from '@/features/fleets/api';
import { useMaintenancesByVehicle } from '@/features/maintenances/api';
import { getMaintenanceState } from '@/features/maintenances/dates';
import { MaintenancesTab } from '@/features/maintenances/MaintenancesTab';
import { usePartsByVehicle } from '@/features/parts/api';
import { PartsTab } from '@/features/parts/PartsTab';
import { es } from '@/i18n/es';
import { todayIso } from '@/lib/calendar';
import { useUpdateVehicle, useVehicle } from './api';
import { CirculationCardPanel } from './CirculationCardPanel';
import { DeleteVehicleDialog } from './DeleteVehicleDialog';
import { PlateImagePanel } from './PlateImagePanel';
import { VehiclePhotosPanel } from './VehiclePhotosPanel';
import { VehicleForm } from './VehicleForm';

export function VehicleDetailPage() {
  const t = es.vehicles.detail;
  const { vehicleId = '' } = useParams();
  const vehicle = useVehicle(vehicleId);
  const fleets = useFleetsWithStats();
  const [tab, setTab] = useVehicleTab();
  const parts = usePartsByVehicle(vehicleId);
  const maintenances = useMaintenancesByVehicle(vehicleId);
  const [deleting, setDeleting] = useState(false);

  if (vehicle.isPending || fleets.isPending) return <LoadingState />;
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
          <Link to={FLEETS_PATH} className="text-accent underline underline-offset-4">
            {es.fleets.backToFleets}
          </Link>
        }
      />
    );
  }

  const v = vehicle.data;
  const fleet = fleets.data.find((f) => f.id === v.fleetId);
  const today = todayIso();
  const overdueCount = (maintenances.data ?? []).filter(
    (m) => getMaintenanceState(m, today) === 'overdue',
  ).length;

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
        eyebrow={
          <span className="flex flex-wrap items-center gap-3">
            <span>
              {v.internalCode} · {v.brand} {v.model} ({v.year})
            </span>
            <VehicleStatusBadge status={v.status} />
          </span>
        }
        actions={
          <Button variant="danger" icon={<TrashIcon />} onClick={() => setDeleting(true)}>
            {t.deleteVehicle}
          </Button>
        }
      />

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
            id: 'repuestos',
            label: es.parts.tabLabel(parts.data ? parts.data.length : null),
            content: <PartsTab vehicle={v} />,
          },
          {
            id: 'mantenimientos',
            label: es.maintenances.tabLabel,
            badge: { count: overdueCount, label: es.maintenances.overdueBadge(overdueCount) },
            content: <MaintenancesTab vehicle={v} />,
          },
        ]}
      />

      <DeleteVehicleDialog vehicle={v} open={deleting} onClose={() => setDeleting(false)} />
    </>
  );
}

/**
 * Mobile/tablet: circulation card and plate photo, then the form and the truck photos.
 * Desktop: form and truck photos on the left, circulation card and plate photo on the right.
 */
function VehicleDataTab({ vehicle, fleets }: { vehicle: Vehicle; fleets: Fleet[] }) {
  const t = es.vehicles.detail;
  const update = useUpdateVehicle();
  const toast = useToast();

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-6 lg:order-2">
        <CirculationCardPanel vehicle={vehicle} />
        <PlateImagePanel vehicle={vehicle} />
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <GlassPanel as="section" aria-label={es.vehicles.form.sectionGeneral}>
          <h2 className="mb-4 text-xl">{es.vehicles.form.sectionGeneral}</h2>
          <VehicleForm
            // Remount after each save so the saved values become the new baseline.
            key={vehicle.updatedAt}
            vehicle={vehicle}
            fleets={fleets}
            submitLabel={es.common.saveChanges}
            onSubmit={async (values) => {
              const saved = await update.mutateAsync({ id: vehicle.id, input: values });
              const moved = saved.fleetId !== vehicle.fleetId;
              const fleetName = fleets.find((f) => f.id === saved.fleetId)?.name ?? '';
              toast.show(moved ? t.movedFleet(fleetName) : t.saved, 'success');
            }}
          />
        </GlassPanel>
        <VehiclePhotosPanel vehicle={vehicle} />
      </div>
    </div>
  );
}

const TABS = ['datos', 'repuestos', 'mantenimientos'] as const;
type VehicleTab = (typeof TABS)[number];

/** Active tab in the URL (?pestana=repuestos), so reload, Back and shared links keep it. */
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
