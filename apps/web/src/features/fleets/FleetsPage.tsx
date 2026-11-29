import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, EmptyState, ErrorState, PlusIcon, useFirstAppearance } from '@/components/ui';
import { useCan } from '@/hooks/useAuth';
import type { FleetWithStats } from '@/domain';
import { useScheduledMaintenances } from '@/features/maintenances/api';
import { countDueByFleet, dueCountsFor } from '@/features/maintenances/maintenance-alerts';
import { useAllVehicles } from '@/features/vehicles/api';
import { es } from '@/i18n/es';
import { todayIso } from '@/lib/calendar';
import { cn } from '@/lib/cn';
import { staggerStyle } from '@/lib/motion';
import { useFleetsWithStats } from './api';
import { DeleteFleetDialog } from './DeleteFleetDialog';
import { FleetCard } from './FleetCard';
import { FleetFormModal } from './FleetFormModal';
import { healthByFleet, healthFor, summarizeFleets } from './fleet-summary';
import { FleetsSkeleton } from './FleetsSkeleton';
import { FleetSummary } from './FleetSummary';
import { WorkshopSummary } from './WorkshopSummary';
import { NewFleetTile } from './NewFleetTile';

type FormState = { open: false } | { open: true; fleet: FleetWithStats | null };

export function FleetsPage() {
  const t = es.fleets;
  const fleets = useFleetsWithStats();
  const vehicles = useAllVehicles();
  const scheduled = useScheduledMaintenances();
  const today = todayIso();
  // Counts load separately: cards show without them first, never an error for the whole page.
  const alerts = useMemo(
    () =>
      vehicles.data && scheduled.data
        ? countDueByFleet(vehicles.data, scheduled.data, today)
        : null,
    [vehicles.data, scheduled.data, today],
  );
  const overview = useMemo(
    () =>
      vehicles.data && scheduled.data
        ? {
            summary: summarizeFleets(vehicles.data, scheduled.data, today),
            health: healthByFleet(vehicles.data, scheduled.data, today),
          }
        : null,
    [vehicles.data, scheduled.data, today],
  );
  const [form, setForm] = useState<FormState>({ open: false });
  const [toDelete, setToDelete] = useState<FleetWithStats | null>(null);
  // Fleet cards rise in staggered once per visit, when they first appear.
  const entering = useFirstAppearance(fleets.isSuccess);

  const canManage = useCan('fleets.manage');
  const newFleetButton = canManage && (
    <Button icon={<PlusIcon />} onClick={() => setForm({ open: true, fleet: null })}>
      {t.newFleet}
    </Button>
  );

  return (
    <>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={newFleetButton || undefined}
      />
      {fleets.isSuccess && fleets.data.length > 0 && (
        <>
          <FleetSummary summary={overview?.summary ?? null} />
          <WorkshopSummary />
        </>
      )}

      {fleets.isPending ? (
        <FleetsSkeleton />
      ) : fleets.isError ? (
        <ErrorState onRetry={() => fleets.refetch()} />
      ) : fleets.data.length === 0 ? (
        <EmptyState
          title={t.emptyTitle}
          description={t.emptyDescription}
          action={newFleetButton || undefined}
        />
      ) : (
        <ul data-stagger="list" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fleets.data.map((fleet, i) => (
            <li
              key={fleet.id}
              className={cn(entering && 'animate-enter')}
              style={entering ? staggerStyle(i) : undefined}
            >
              <FleetCard
                fleet={fleet}
                alerts={alerts ? dueCountsFor(alerts, fleet.id) : null}
                health={overview ? healthFor(overview.health, fleet.id) : null}
                onEdit={canManage ? () => setForm({ open: true, fleet }) : undefined}
                onDelete={canManage ? () => setToDelete(fleet) : undefined}
              />
            </li>
          ))}
          {canManage && (
            <li
              className={cn(entering && 'animate-enter')}
              style={entering ? staggerStyle(fleets.data.length) : undefined}
            >
              <NewFleetTile onClick={() => setForm({ open: true, fleet: null })} />
            </li>
          )}
        </ul>
      )}

      <FleetFormModal
        open={form.open}
        fleet={form.open ? form.fleet : null}
        onClose={() => setForm({ open: false })}
      />
      <DeleteFleetDialog fleet={toDelete} onClose={() => setToDelete(null)} />
    </>
  );
}
