import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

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
  className?: string;
}

/** One summary figure (fleet panel): label on top, big number below. The label always names it. */
export function StatCard({ label, value, tone = 'default', icon, className }: StatCardProps) {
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
        {value ?? '–'}
      </p>
    </div>
  );
}
