import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import { ChartIcon, PackageIcon, TruckIcon } from '@/components/ui';
import { cn } from '@/lib/cn';

interface NavItem {
  label: string;
  icon: ReactNode;
  to?: string;
}

const ITEMS: NavItem[] = [
  { label: 'Flotas', icon: <TruckIcon />, to: '/flotas' },
  { label: 'Pedidos', icon: <PackageIcon /> },
  { label: 'Reportes', icon: <ChartIcon /> },
];

const itemBase =
  'flex min-h-touch w-full items-center gap-3 rounded-control px-3 text-[15px] font-medium';

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-1">
      {ITEMS.map((item) => (
        <li key={item.label}>
          {item.to ? (
            <NavLink
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  itemBase,
                  'transition-colors',
                  isActive ? 'bg-accent/16 text-fg' : 'text-muted hover:bg-white/6 hover:text-fg',
                )
              }
            >
              <span className="text-accent">{item.icon}</span>
              {item.label}
            </NavLink>
          ) : (
            <span
              aria-disabled="true"
              className={cn(itemBase, 'cursor-not-allowed gap-2 text-muted/70')}
            >
              {item.icon}
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              <span className="shrink-0 rounded-full bg-white/8 px-1.5 py-0.5 text-[11px] text-muted">
                Próximamente
              </span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
