import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

interface FilterChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string;
  /** Shown in a pill next to the label; omitted while unknown. */
  count?: number | null;
  pressed: boolean;
  /** `danger`: red border and text (e.g. "Con mantenimiento vencido"). */
  tone?: 'default' | 'danger';
}

/** Toggle chip for list filters, with an optional count. A real button with aria-pressed. */
export function FilterChip({
  label,
  count,
  pressed,
  tone = 'default',
  className,
  ...props
}: FilterChipProps) {
  const danger = tone === 'danger';
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cn(
        'inline-flex min-h-touch items-center gap-2 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors',
        pressed
          ? danger
            ? 'border-danger bg-danger text-on-primary'
            : 'border-primary bg-primary text-on-primary'
          : danger
            ? 'border-danger bg-bg text-danger hover:bg-danger-tint'
            : 'border-control-border bg-bg text-fg hover:bg-surface',
        className,
      )}
      {...props}
    >
      {label}
      {/* Space so the accessible name reads "Todos 19" (flex ignores it visually). */}
      {count !== undefined && count !== null && ' '}
      {count !== undefined && count !== null && (
        <span
          className={cn(
            'inline-flex min-w-6 items-center justify-center rounded-full px-1.5 text-xs leading-5 font-semibold tabular-nums',
            pressed
              ? 'bg-bg text-fg'
              : danger
                ? 'bg-danger-tint text-danger-strong'
                : 'bg-surface text-muted',
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}
