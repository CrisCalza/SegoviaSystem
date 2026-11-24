import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useCountUp } from './useCountUp';

export type StatTone = 'default' | 'danger' | 'primary';

const VALUE_TONES: Record<StatTone, string> = {
  default: 'text-fg',
  danger: 'text-danger',
  primary: 'text-primary',
};

interface StatCardProps {
  label: string;
  /** Null while loading: shows a dash. */
  value: number | null;
  tone?: StatTone;
  icon?: ReactNode;
  /** Count up from zero the first time the number is known (fleet summary). */
  countUp?: boolean;
  className?: string;
}

/** One summary figure (fleet panel): label on top, big number below. The label always names it. */
export function StatCard({
  label,
  value,
  tone = 'default',
  icon,
  countUp = false,
  className,
}: StatCardProps) {
  const shown = useCountUp(value, countUp);
  const counting = shown !== value;
  return (
    <div
      className={cn(
        'card flex h-full flex-col justify-between gap-2 rounded-card p-4 sm:p-5',
        className,
      )}
    >
      <p className="flex items-center gap-2 text-sm text-muted">
        {icon && <span className="shrink-0 text-muted">{icon}</span>}
        <span className="min-w-0">{label}</span>
      </p>
      <p
        className={cn(
          'font-display text-page leading-none font-semibold tabular-nums',
          VALUE_TONES[tone],
        )}
      >
        {counting ? (
          <>
            {/* Screen readers get the final number, not every step of the count. */}
            <span aria-hidden="true">{shown}</span>
            <span className="sr-only">{value}</span>
          </>
        ) : (
          (value ?? '–')
        )}
      </p>
    </div>
  );
}
