import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { ArrowRightIcon } from './icons';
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
  /**
   * Destination: the whole card becomes one link, with a last line "Ver … →" (`linkLabel`).
   * Nothing interactive goes inside it.
   */
  to?: string;
  linkLabel?: string;
}

/** One summary figure (fleet panel): label on top, big number below. The label always names it. */
export function StatCard({
  label,
  value,
  tone = 'default',
  icon,
  countUp = false,
  className,
  to,
  linkLabel,
}: StatCardProps) {
  const shown = useCountUp(value, countUp);
  const counting = shown !== value;
  const content = (
    <>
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
      {to && linkLabel && (
        <span className="mt-auto inline-flex items-center gap-1.5 pt-1 text-sm font-semibold text-primary group-hover:underline underline-offset-4">
          {linkLabel}
          <ArrowRightIcon size={16} />
        </span>
      )}
    </>
  );
  const base = 'card flex h-full flex-col gap-2 rounded-card p-4 sm:p-5';
  if (to) {
    return (
      <Link
        to={to}
        data-testid="stat-card"
        className={cn(
          base,
          'group transition-[translate,border-color] duration-(--dur-hover) ease-out hover:border-primary motion-safe:hover:-translate-y-[3px]',
          className,
        )}
      >
        {content}
      </Link>
    );
  }
  return (
    <div data-testid="stat-card" className={cn(base, className)}>
      {content}
    </div>
  );
}
