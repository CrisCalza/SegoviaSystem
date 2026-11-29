import { Link } from 'react-router';
import { INVENTORY_PATH, WORK_ORDERS_PATH } from '@/app/paths';
import { AlertIcon, PackageIcon, StatCard } from '@/components/ui';
import { useStock } from '@/features/purchases/api';
import { useWorkOrders } from '@/features/workshop/api';
import { es } from '@/i18n/es';

/**
 * Two more figures on /flotas (docs/spec/04-pantallas.md, Tablero): parts below the minimum
 * and open work orders (open or in progress), each with a link to its filtered list. Both come
 * from views (inventory_stock) or from the orders themselves: nothing is stored.
 */
export function WorkshopSummary() {
  const t = es.fleets.workshopSummary;
  const stock = useStock();
  const orders = useWorkOrders();
  const below = stock.data ? stock.data.filter((s) => s.belowMin).length : null;
  const open = orders.data
    ? orders.data.filter((w) => w.status === 'open' || w.status === 'in_progress').length
    : null;
  const link =
    'mt-2 inline-flex min-h-touch items-center text-sm font-semibold text-primary underline-offset-4 hover:underline';
  return (
    <section aria-label={t.label} className="mb-6 sm:mb-8">
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
        <li>
          <StatCard
            countUp
            label={t.belowMin}
            value={below}
            tone="danger"
            icon={<AlertIcon size={18} />}
          />
          <Link to={`${INVENTORY_PATH}?bajo=1`} className={link}>
            {t.seeBelowMin}
          </Link>
        </li>
        <li>
          <StatCard
            countUp
            label={t.openOrders}
            value={open}
            tone="primary"
            icon={<PackageIcon size={18} />}
          />
          <Link to={`${WORK_ORDERS_PATH}?estado=activas`} className={link}>
            {t.seeOpenOrders}
          </Link>
        </li>
      </ul>
    </section>
  );
}
