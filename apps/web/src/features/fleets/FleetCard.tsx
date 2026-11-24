import { Link } from 'react-router';
import {
  Badge,
  Button,
  ChevronRightIcon,
  EditIcon,
  ProgressBar,
  TrashIcon,
  TruckIcon,
} from '@/components/ui';
import { fleetVehiclesPath } from '@/app/paths';
import { MAINTENANCE_DUE_SOON_DAYS } from '@/features/maintenances/dates';
import type { DueCounts } from '@/features/maintenances/maintenance-alerts';
import type { FleetWithStats } from '@/domain';
import { es } from '@/i18n/es';
import { upToDateRatio, type FleetHealth } from './fleet-summary';

interface FleetCardProps {
  fleet: FleetWithStats;
  /** Overdue / due-soon maintenance counts; null while loading. */
  alerts: DueCounts | null;
  /** Vehicles up to date / with a warning; null while loading. */
  health: FleetHealth | null;
  /** Omitted when the user may not manage fleets: the buttons are hidden. */
  onEdit?: () => void;
  onDelete?: () => void;
}

/**
 * The whole card opens the fleet: the fleet name is the real link and its ::after covers the card
 * ("stretched link"), so Edit and Delete stay real buttons above it (a link cannot contain buttons).
 */
export function FleetCard({ fleet, alerts, health, onEdit, onDelete }: FleetCardProps) {
  const t = es.fleets;
  return (
    <article className="card relative flex h-full flex-col gap-4 rounded-card p-5 transition-[translate,border-color] duration-(--dur-hover) ease-out motion-safe:hover:-translate-y-[3px] focus-within:border-primary hover:border-primary sm:p-6">
      <div className="flex items-start gap-4">
        <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary">
          <TruckIcon size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-section break-words">
            <Link
              to={fleetVehiclesPath(fleet.id)}
              className="stretched-link rounded-control outline-none"
            >
              {fleet.name}
            </Link>
          </h2>
          <p className="mt-1 text-sm break-words text-muted">
            <span className="sr-only">{t.owner}: </span>
            {fleet.ownerName}
          </p>
        </div>
      </div>

      <p className="flex items-baseline gap-2">
        <span className="sr-only">{t.vehicleCount(fleet.vehicleCount)}</span>
        <span aria-hidden="true" className="font-display text-page font-semibold tabular-nums">
          {fleet.vehicleCount}
        </span>
        <span aria-hidden="true" className="text-sm text-muted">
          {t.vehicleWord(fleet.vehicleCount)}
        </span>
      </p>

      {health &&
        (health.total === 0 ? (
          <p className="text-sm text-muted">{t.noVehiclesYet}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <ProgressBar value={upToDateRatio(health)} label={t.upToDateLabel} />
            <p className="text-sm text-muted">{t.health(health.upToDate, health.withWarning)}</p>
          </div>
        ))}

      {alerts && (
        <div role="group" className="flex flex-wrap gap-2" aria-label={t.maintenanceAlerts}>
          <Badge tone={alerts.overdue > 0 ? 'danger' : 'neutral'}>
            {t.overdueCount(alerts.overdue)}
          </Badge>
          <Badge tone={alerts.dueSoon > 0 ? 'danger-outline' : 'neutral'}>
            {t.dueSoonCount(alerts.dueSoon, MAINTENANCE_DUE_SOON_DAYS)}
          </Badge>
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3">
        <span
          aria-hidden="true"
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary"
        >
          {t.viewVehicles}
          <ChevronRightIcon size={18} />
        </span>
        {/* relative z-10: above the stretched link, so these stay clickable. */}
        {(onEdit || onDelete) && (
          <div className="relative z-10 flex gap-1">
            {onEdit && (
              <Button
                variant="ghost"
                size="sm"
                className="w-touch px-0"
                icon={<EditIcon size={18} />}
                aria-label={t.editFleet(fleet.name)}
                title={es.common.edit}
                onClick={onEdit}
              />
            )}
            {onDelete && (
              <Button
                variant="danger-ghost"
                size="sm"
                className="w-touch px-0"
                icon={<TrashIcon size={18} />}
                aria-label={t.deleteFleet(fleet.name)}
                title={es.common.delete}
                onClick={onDelete}
              />
            )}
          </div>
        )}
      </div>
    </article>
  );
}
