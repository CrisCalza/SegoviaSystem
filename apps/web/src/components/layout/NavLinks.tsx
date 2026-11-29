import { useId, type ReactNode } from 'react';
import { NavLink, useMatch } from 'react-router';
import {
  AUDIT_PATH,
  CATALOGS_PATH,
  DIAGNOSES_PATH,
  WORK_ORDERS_PATH,
  EMPLOYEES_PATH,
  INVENTORY_PATH,
  PARTS_PATH,
  PURCHASES_PATH,
  SUPPLIERS_PATH,
  USERS_PATH,
} from '@/app/paths';
import { ChartIcon, FileIcon, PackageIcon, TruckIcon, UserIcon, UsersIcon } from '@/components/ui';
import type { Capability } from '@/domain';
import { useCurrentUser } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { cn } from '@/lib/cn';

interface NavItem {
  label: string;
  icon: ReactNode;
  to?: string;
  /** Extra path pattern that also marks the item as active. */
  alsoActiveOn?: string;
  /** Shown only to users with this capability. */
  capability?: Capability;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Menu groups of docs/spec/04-pantallas.md. */
const GROUPS: NavGroup[] = [
  {
    label: es.nav.groups.fleet,
    items: [
      { label: es.nav.fleets, icon: <TruckIcon />, to: '/flotas', alsoActiveOn: '/vehiculos/*' },
    ],
  },
  {
    label: es.nav.groups.workshop,
    items: [
      {
        label: es.nav.diagnoses,
        icon: <FileIcon />,
        to: DIAGNOSES_PATH,
        alsoActiveOn: '/diagnosticos/*',
      },
      {
        label: es.nav.workOrders,
        icon: <PackageIcon />,
        to: WORK_ORDERS_PATH,
        alsoActiveOn: '/ordenes-de-trabajo/*',
      },
    ],
  },
  {
    label: es.nav.groups.warehouse,
    items: [
      {
        label: es.nav.inventory,
        icon: <ChartIcon />,
        to: INVENTORY_PATH,
        alsoActiveOn: '/inventario/*',
      },
      { label: es.nav.parts, icon: <PackageIcon />, to: PARTS_PATH, alsoActiveOn: '/repuestos/*' },
      {
        label: es.nav.purchases,
        icon: <FileIcon />,
        to: PURCHASES_PATH,
        alsoActiveOn: '/compras/*',
      },
      {
        label: es.nav.suppliers,
        icon: <UsersIcon />,
        to: SUPPLIERS_PATH,
        alsoActiveOn: '/proveedores/*',
      },
    ],
  },
  {
    label: es.nav.groups.admin,
    items: [
      {
        label: es.nav.employees,
        icon: <UserIcon />,
        to: EMPLOYEES_PATH,
        alsoActiveOn: '/empleados/*',
      },
      { label: es.nav.catalogs, icon: <FileIcon />, to: CATALOGS_PATH },
      { label: es.nav.users, icon: <UsersIcon />, to: USERS_PATH, capability: 'users.manage' },
      { label: es.nav.audit, icon: <FileIcon />, to: AUDIT_PATH, capability: 'audit.read' },
    ],
  },
  {
    label: es.nav.groups.soon,
    items: [
      { label: es.nav.orders, icon: <PackageIcon /> },
      { label: es.nav.reports, icon: <ChartIcon /> },
    ],
  },
];

const itemBase =
  'flex min-h-touch w-full items-center gap-3 rounded-control px-3 text-[15px] font-medium';
// Enabled links: exactly 44 px tall (the disabled ones grow to fit their "Próximamente" badge).
const linkHeight = 'h-touch';

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const { data: user } = useCurrentUser();
  const visible = (item: NavItem) =>
    !item.capability || (user?.capabilities.includes(item.capability) ?? false);
  return (
    <div className="flex flex-col gap-4">
      {GROUPS.map((group) => (
        <NavGroupList
          key={group.label}
          group={{ ...group, items: group.items.filter(visible) }}
          onNavigate={onNavigate}
        />
      ))}
    </div>
  );
}

function NavGroupList({ group, onNavigate }: { group: NavGroup; onNavigate?: () => void }) {
  const headingId = useId();
  const items = group.items;
  if (items.length === 0) return null;
  return (
    <div>
      <p
        id={headingId}
        className="mb-1 px-3 text-xs font-semibold tracking-wide text-muted uppercase"
      >
        {group.label}
      </p>
      <ul aria-labelledby={headingId} className="flex flex-col gap-1">
        {items.map((item) => (
          <li key={item.label}>
            {item.to ? (
              <ActiveNavLink item={item} to={item.to} onNavigate={onNavigate} />
            ) : (
              <span
                aria-disabled="true"
                className={cn(itemBase, 'cursor-not-allowed py-1.5 text-muted')}
              >
                {item.icon}
                {/* Label and badge stacked: never truncated, whatever the sidebar width. */}
                <span className="flex min-w-0 flex-col items-start gap-0.5">
                  <span className="text-muted">{item.label}</span>
                  <span className="rounded-full border border-border bg-surface px-2 py-px text-xs leading-4 text-muted">
                    {es.nav.comingSoon}
                  </span>
                </span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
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
          linkHeight,
          'transition-colors',
          // Active: blue text on a light blue tint, with a 3 px red bar on the left.
          isActive || extraMatch
            ? 'bg-primary-tint text-primary shadow-[inset_3px_0_0_var(--color-danger)]'
            : 'text-fg hover:bg-surface',
        )
      }
    >
      <span className="text-primary">{item.icon}</span>
      {item.label}
    </NavLink>
  );
}
