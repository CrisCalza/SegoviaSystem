import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { GlassPanel } from './GlassPanel';

export interface TableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
  /** Shown as the card title on mobile. Exactly one column should set it. */
  primary?: boolean;
  /** Hide this column in the mobile card view (keep key fields and status visible). */
  hideOnMobile?: boolean;
}

export interface TableProps<T> {
  caption: string;
  columns: TableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  /** Rendered at the end of each row (desktop) / bottom of each card (mobile). */
  actions?: (row: T) => ReactNode;
  empty?: ReactNode;
}

/**
 * Table on tablet/desktop (≥ 640 px) and stacked cards on mobile, one card per row.
 */
export function Table<T>({ caption, columns, rows, getRowKey, actions, empty }: TableProps<T>) {
  if (rows.length === 0 && empty) return <>{empty}</>;

  const primary = columns.find((c) => c.primary) ?? columns[0];
  const secondary = columns.filter((c) => c !== primary && !c.hideOnMobile);

  return (
    <>
      {/* Mobile: cards */}
      <ul className="flex flex-col gap-3 sm:hidden" aria-label={caption}>
        {rows.map((row) => (
          <li key={getRowKey(row)}>
            <GlassPanel padded={false} className="p-4">
              {primary && (
                <p className="font-display text-lg font-medium break-words">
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
            </GlassPanel>
          </li>
        ))}
      </ul>

      {/* Tablet & desktop: table inside a glass panel */}
      <GlassPanel padded={false} className="hidden overflow-x-auto sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-glass-border text-muted">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn('px-5 py-4 font-medium', col.align === 'right' && 'text-right')}
                >
                  {col.header}
                </th>
              ))}
              {actions && (
                <th scope="col" className="px-5 py-4 text-right font-medium">
                  <span className="sr-only">Acciones</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={getRowKey(row)}
                className="border-b border-white/6 last:border-0 hover:bg-white/3"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn('px-5 py-3.5', col.align === 'right' && 'text-right')}
                  >
                    {col.render(row)}
                  </td>
                ))}
                {actions && (
                  <td className="px-5 py-2">
                    <div className="flex justify-end gap-2">{actions(row)}</div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </GlassPanel>
    </>
  );
}
