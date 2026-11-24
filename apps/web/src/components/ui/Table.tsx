import type { ReactNode } from 'react';
import { es } from '@/i18n/es';
import { cn } from '@/lib/cn';
import { staggerStyle } from '@/lib/motion';
import { Card } from './Card';
import { SortAscIcon, SortDescIcon, SortIcon } from './icons';

export type SortDirection = 'asc' | 'desc';

export interface TableSort {
  key: string;
  direction: SortDirection;
}

export interface TableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
  /** Shown as the card title on mobile. Exactly one column should set it. */
  primary?: boolean;
  /** Hide this column in the mobile card view (keep key fields and status visible). */
  hideOnMobile?: boolean;
  /** Hide this column on tablet (640–1023 px), where wide tables would scroll; shown from desktop up. */
  hideOnTablet?: boolean;
  /** Header becomes a sort button (requires `onSortChange`). */
  sortable?: boolean;
}

export interface TableProps<T> {
  caption: string;
  columns: TableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  /** Rendered at the end of each row (desktop) / bottom of each card (mobile). */
  actions?: (row: T) => ReactNode;
  empty?: ReactNode;
  sort?: TableSort;
  /** Called with the column key when a sortable header is pressed. */
  onSortChange?: (key: string) => void;
  /** Tighter cell padding for tables with many columns. */
  dense?: boolean;
  /** Extra classes for a row (table) and its card (mobile), e.g. to highlight overdue items. */
  getRowClassName?: (row: T) => string | undefined;
  /** Rows and cards rise in staggered (first appearance of a list only; see useFirstAppearance). */
  animateRows?: boolean;
}

/**
 * Table on tablet/desktop (≥ 640 px) and stacked cards on mobile, one card per row.
 */
export function Table<T>({
  caption,
  columns,
  rows,
  getRowKey,
  actions,
  empty,
  sort,
  onSortChange,
  dense = false,
  getRowClassName,
  animateRows = false,
}: TableProps<T>) {
  const cellX = dense ? 'px-3' : 'px-5';
  if (rows.length === 0 && empty) return <>{empty}</>;

  const primary = columns.find((c) => c.primary) ?? columns[0];
  const secondary = columns.filter((c) => c !== primary && !c.hideOnMobile);

  return (
    <>
      {/* Mobile: cards */}
      {/* data-stagger="list": the page entry leaves lists to their own row stagger. */}
      <ul data-stagger="list" className="flex flex-col gap-3 sm:hidden" aria-label={caption}>
        {rows.map((row, i) => (
          <li
            key={getRowKey(row)}
            className={cn(animateRows && 'animate-enter')}
            style={animateRows ? staggerStyle(i) : undefined}
          >
            <Card padded={false} className={cn('p-4', getRowClassName?.(row))}>
              {primary && (
                <p className="font-display text-lg font-semibold break-words">
                  {primary.render(row)}
                </p>
              )}
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                {secondary.map((col) => (
                  <div key={col.key} className="contents">
                    <dt className="text-muted">{col.header}</dt>
                    <dd className="min-w-0 text-right break-words">{col.render(row)}</dd>
                  </div>
                ))}
              </dl>
              {actions && (
                <div className="mt-4 flex flex-wrap justify-end gap-2">{actions(row)}</div>
              )}
            </Card>
          </li>
        ))}
      </ul>

      {/* Tablet & desktop: table inside a card */}
      {/* relative: keeps the sr-only (absolute) caption inside the scroll container. */}
      <Card padded={false} data-stagger="list" className="relative hidden overflow-x-auto sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-border bg-surface text-muted">
              {columns.map((col) => {
                const active = sort?.key === col.key;
                const canSort = col.sortable && onSortChange;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={
                      active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined
                    }
                    className={cn(
                      'font-medium',
                      col.hideOnTablet && 'hidden lg:table-cell',
                      canSort ? (dense ? 'px-1 py-1.5' : 'px-2 py-1.5') : `${cellX} py-4`,
                      col.align === 'right' && 'text-right',
                    )}
                  >
                    {canSort ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(col.key)}
                        className={cn(
                          'inline-flex min-h-touch items-center gap-1.5 rounded-control hover:bg-surface hover:text-fg',
                          dense ? 'px-2 text-left' : 'px-3',
                          active && 'text-fg',
                        )}
                      >
                        {col.header}
                        {active ? (
                          sort.direction === 'asc' ? (
                            <SortAscIcon size={16} className="text-primary" />
                          ) : (
                            <SortDescIcon size={16} className="text-primary" />
                          )
                        ) : (
                          <SortIcon size={16} className="opacity-50" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
              {actions && (
                <th scope="col" className={cn(cellX, 'py-4 text-right font-medium')}>
                  <span className="sr-only">{es.common.actions}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={getRowKey(row)}
                className={cn(
                  'border-b border-border transition-colors last:border-0 hover:bg-primary-wash',
                  animateRows && 'animate-enter',
                  getRowClassName?.(row),
                )}
                style={animateRows ? staggerStyle(i) : undefined}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      cellX,
                      'py-3.5',
                      col.align === 'right' && 'text-right tabular-nums',
                      col.hideOnTablet && 'hidden lg:table-cell',
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
                {actions && (
                  <td className={cn(cellX, 'py-2')}>
                    <div className="flex justify-end gap-2">{actions(row)}</div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
