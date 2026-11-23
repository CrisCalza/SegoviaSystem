import { Link } from 'react-router';
import { Badge, Button, ChevronRightIcon, EditIcon, TrashIcon, TruckIcon } from '@/components/ui';
import { MAINTENANCE_DUE_SOON_DAYS } from '@/features/maintenances/dates';
import type { DueCounts } from '@/features/maintenances/maintenance-alerts';
import type { FleetWithStats } from '@/domain';
import { es } from '@/i18n/es';
import { fleetVehiclesPath } from '@/app/paths';

interface FleetCardProps {
  fleet: FleetWithStats;
  /** Overdue / due-soon maintenance counts; null while loading. */
  alerts: DueCounts | null;
  onEdit: () => void;
  onDelete: () => void;
}

export function FleetCard({ fleet, alerts, onEdit, onDelete }: FleetCardProps) {
  const t = es.fleets;
  return (
    <article className="glass flex h-full flex-col rounded-panel transition-colors focus-within:border-accent/60 hover:border-accent/60">
      <Link
        to={fleetVehiclesPath(fleet.id)}
        className="group flex flex-1 items-start gap-4 rounded-t-panel p-5 hover:bg-white/4 sm:p-6"
      >
        <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent/16 text-accent">
          <TruckIcon size={24} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-xl font-medium break-words">{fleet.name}</span>
          <span className="mt-1 block text-sm break-words text-muted">
            <span className="sr-only">{t.owner}: </span>
            {fleet.ownerName}
          </span>
          <span className="mt-3 inline-flex rounded-full bg-accent/16 px-3 py-1 text-sm font-medium text-accent">
            {t.vehicleCount(fleet.vehicleCount)}
          </span>
          {alerts && (
            <span
              role="group"
              className="mt-2 flex flex-wrap gap-2"
              aria-label={t.maintenanceAlerts}
            >
              <Badge tone={alerts.overdue > 0 ? 'danger' : 'neutral'}>
                {t.overdueCount(alerts.overdue)}
              </Badge>
              <Badge tone={alerts.dueSoon > 0 ? 'warning' : 'neutral'}>
                {t.dueSoonCount(alerts.dueSoon, MAINTENANCE_DUE_SOON_DAYS)}
              </Badge>
            </span>
          )}
        </span>
        <ChevronRightIcon className="mt-3 text-muted transition-transform group-hover:translate-x-0.5" />
      </Link>
      <div className="flex flex-wrap justify-end gap-2 border-t border-glass-border px-3 py-2">
        <Button
          variant="ghost"
          size="sm"
          icon={<EditIcon size={18} />}
          aria-label={t.editFleet(fleet.name)}
          onClick={onEdit}
        >
          {es.common.edit}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-danger-text"
          icon={<TrashIcon size={18} />}
          aria-label={t.deleteFleet(fleet.name)}
          onClick={onDelete}
        >
          {es.common.delete}
        </Button>
      </div>
    </article>
  );
}
