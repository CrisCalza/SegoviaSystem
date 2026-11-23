import type { ReactNode } from 'react';
import { NavLink, useMatch } from 'react-router';
import { ChartIcon, PackageIcon, TruckIcon } from '@/components/ui';
import { es } from '@/i18n/es';
import { cn } from '@/lib/cn';

interface NavItem {
  label: string;
  icon: ReactNode;
  to?: string;
  /** Extra path pattern that also marks the item as active. */
  alsoActiveOn?: string;
}

const ITEMS: NavItem[] = [
  { label: es.nav.fleets, icon: <TruckIcon />, to: '/flotas', alsoActiveOn: '/vehiculos/*' },
  { label: es.nav.orders, icon: <PackageIcon /> },
  { label: es.nav.reports, icon: <ChartIcon /> },
];

const itemBase =
  'flex min-h-touch w-full items-center gap-3 rounded-control px-3 text-[15px] font-medium';

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-1">
      {ITEMS.map((item) => (
        <li key={item.label}>
          {item.to ? (
            <ActiveNavLink item={item} to={item.to} onNavigate={onNavigate} />
          ) : (
            <span aria-disabled="true" className={cn(itemBase, 'cursor-not-allowed py-1.5')}>
              {item.icon}
              {/* Label and badge stacked: never truncated, whatever the sidebar width. */}
              <span className="flex min-w-0 flex-col items-start gap-0.5">
                <span className="text-muted">{item.label}</span>
                <span className="rounded-full bg-white/8 px-2 py-px text-[11px] leading-4 text-muted">
                  {es.nav.comingSoon}
                </span>
              </span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function ActiveNavLink({
  item,
  to,
  onNavigate,
}: {
  item: NavItem;
  to: string;
  onNavigate?: () => void;
}) {
  const extraMatch = useMatch(item.alsoActiveOn ?? '/__never__');
  return (
    <NavLink
      to={to}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          itemBase,
          'transition-colors',
          isActive || extraMatch
            ? 'bg-accent/16 text-fg'
            : 'text-muted hover:bg-white/6 hover:text-fg',
        )
      }
    >
      <span className="text-accent">{item.icon}</span>
      {item.label}
    </NavLink>
  );
}
