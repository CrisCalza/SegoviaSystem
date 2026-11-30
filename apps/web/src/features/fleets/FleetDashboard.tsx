import { INVENTORY_PATH, WORK_ORDERS_PATH } from '@/app/paths';
import {
  AlertIcon,
  ClipboardIcon,
  ClockIcon,
  PackageIcon,
  StatCard,
  TruckIcon,
  WrenchIcon,
} from '@/components/ui';
import { MAINTENANCE_DUE_SOON_DAYS } from '@/features/maintenances/dates';
import { es } from '@/i18n/es';
import { useWorkshopFigures } from './dashboard-figures';
import type { FleetsSummary } from './fleet-summary';

/** ?bajo=1 on /inventario and ?estado=activas on /ordenes-de-trabajo (the cards' destinations). */
export const BELOW_MIN_PATH = `${INVENTORY_PATH}?bajo=1`;
export const ACTIVE_ORDERS_PATH = `${WORK_ORDERS_PATH}?estado=activas`;

/**
 * The /flotas panel (docs/spec/04-pantallas.md, Tablero): one responsive grid of six equal
 * cards (3 columns from 1024 px, 2 from 640 px, 1 on mobile). A card with a destination is one
 * link with a last line "Ver … →". Dashes while loading, then each figure counts up once.
 */
export function FleetDashboard({ summary }: { summary: FleetsSummary | null }) {
  const t = es.fleets.summary;
  const w = es.fleets.workshopSummary;
  const workshop = useWorkshopFigures();
  return (
    <section aria-label={es.fleets.summaryLabel} className="mb-6">
      <ul className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
            icon={<ClockIcon size={18} />}
          />
        </li>
        <li>
          <StatCard
            countUp
            label={t.inShop}
            value={summary?.inShop ?? null}
            icon={<WrenchIcon size={18} />}
          />
        </li>
        <li>
          <StatCard
            countUp
            label={w.belowMin}
            value={workshop.belowMin}
            tone="danger"
            icon={<PackageIcon size={18} />}
            to={BELOW_MIN_PATH}
            linkLabel={w.seeBelowMin}
          />
        </li>
        <li>
          <StatCard
            countUp
            label={w.openOrders}
            value={workshop.activeOrders}
            tone="primary"
            icon={<ClipboardIcon size={18} />}
            to={ACTIVE_ORDERS_PATH}
            linkLabel={w.seeOpenOrders}
          />
        </li>
      </ul>
    </section>
  );
}
