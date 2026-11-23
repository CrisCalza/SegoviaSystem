import type { ReactNode } from 'react';
import { getDueState, VEHICLE_STATUS_LABELS, type IsoDate, type VehicleStatus } from '@/domain';
import { cn } from '@/lib/cn';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'neutral' | 'accent';

/** Pill with a 16% tint of the tone and text in the tone color. */
const TONES: Record<BadgeTone, string> = {
  success: 'bg-success/16 text-success',
  warning: 'bg-warning/16 text-warning',
  danger: 'bg-danger/16 text-danger-text',
  neutral: 'bg-neutral/16 text-neutral',
  accent: 'bg-accent/16 text-accent',
};

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium whitespace-nowrap',
        TONES[tone],
        className,
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

const VEHICLE_STATUS_TONES: Record<VehicleStatus, BadgeTone> = {
  available: 'success',
  in_shop: 'warning',
  out_of_service: 'neutral',
};

export function VehicleStatusBadge({ status }: { status: VehicleStatus }) {
  return <Badge tone={VEHICLE_STATUS_TONES[status]}>{VEHICLE_STATUS_LABELS[status]}</Badge>;
}

/** "Próximo" (≤ 15 days, amber) or "Vencido" (red); renders nothing when the date is far away. */
export function DueBadge({ dueOn, today }: { dueOn: IsoDate; today?: IsoDate }) {
  const state = getDueState(dueOn, today);
  if (state === 'overdue') return <Badge tone="danger">Vencido</Badge>;
  if (state === 'upcoming') return <Badge tone="warning">Próximo</Badge>;
  return null;
}
