import { AlertIcon, StatCard, TruckIcon } from '@/components/ui';
import { MAINTENANCE_DUE_SOON_DAYS } from '@/features/maintenances/dates';
import { es } from '@/i18n/es';
import type { FleetsSummary } from './fleet-summary';

/** Row of four figures on top of /flotas; dashes while loading, then they count up once per visit. */
export function FleetSummary({ summary }: { summary: FleetsSummary | null }) {
  const t = es.fleets.summary;
  return (
    <section aria-label={es.fleets.summaryLabel} className="mb-6 sm:mb-8">
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <li>
          <StatCard
            countUp
            label={t.vehicles}
            value={summary?.vehicles ?? null}
            icon={<TruckIcon size={18} />}
          />
        </li>
        <li>
          <StatCard
            countUp
            label={t.overdue}
            value={summary?.overdue ?? null}
            tone="danger"
            icon={<AlertIcon size={18} />}
          />
        </li>
        <li>
          <StatCard
            countUp
            label={t.dueSoon(MAINTENANCE_DUE_SOON_DAYS)}
            value={summary?.dueSoon ?? null}
            tone="primary"
          />
        </li>
        <li>
          <StatCard countUp label={t.inShop} value={summary?.inShop ?? null} />
        </li>
      </ul>
    </section>
  );
}
