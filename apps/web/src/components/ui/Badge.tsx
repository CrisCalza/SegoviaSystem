import type { ReactNode } from 'react';
import { getDueState, VEHICLE_STATUS_LABELS, type IsoDate, type VehicleStatus } from '@/domain';
import { cn } from '@/lib/cn';
import { AlertIcon } from './icons';

/**
 * Status tones: only black, red, blue and grays, and always with text (never color alone).
 * - primary: blue on a light blue tint (Disponible, Próximo later than 15 days, informative)
 * - outline: black border and text on white (En taller)
 * - neutral: gray on a light gray tint (Fuera de servicio, Hecho)
 * - muted: gray border and text on white (Cancelado)
 * - danger-outline: red border and text on white (Próximo within 15 days)
 * - danger: dark red on a light red tint, with an alert icon (Vencido)
 */
export type BadgeTone = 'primary' | 'outline' | 'neutral' | 'muted' | 'danger-outline' | 'danger';

const TONES: Record<BadgeTone, string> = {
  primary: 'border-primary-tint bg-primary-tint text-primary',
  outline: 'border-fg bg-bg text-fg',
  neutral: 'border-neutral-tint bg-neutral-tint text-muted',
  muted: 'border-control-border bg-bg text-muted',
  'danger-outline': 'border-danger bg-bg text-danger',
  danger: 'border-danger-tint bg-danger-tint text-danger-strong',
};

export function Badge({
  tone = 'neutral',
  icon,
  children,
  className,
}: {
  tone?: BadgeTone;
  /** Overrides the default icon (Vencido gets an alert icon). */
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const shownIcon = icon ?? (tone === 'danger' ? <AlertIcon size={14} /> : null);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-sm font-medium whitespace-nowrap',
        TONES[tone],
        className,
      )}
    >
      {shownIcon}
      {children}
    </span>
  );
}

const VEHICLE_STATUS_TONES: Record<VehicleStatus, BadgeTone> = {
  available: 'primary',
  in_shop: 'outline',
  out_of_service: 'neutral',
};

export function VehicleStatusBadge({ status }: { status: VehicleStatus }) {
  return <Badge tone={VEHICLE_STATUS_TONES[status]}>{VEHICLE_STATUS_LABELS[status]}</Badge>;
}

/** "Próximo" (≤ 15 days, red outline) or "Vencido" (red tint + icon); nothing when far away. */
export function DueBadge({ dueOn, today }: { dueOn: IsoDate; today?: IsoDate }) {
  const state = getDueState(dueOn, today);
  if (state === 'overdue') return <Badge tone="danger">Vencido</Badge>;
  if (state === 'upcoming') return <Badge tone="danger-outline">Próximo</Badge>;
  return null;
}
