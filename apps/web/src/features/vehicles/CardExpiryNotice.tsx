import { AlertIcon, InfoIcon } from '@/components/ui';
import { daysUntil, getDueState, type IsoDate } from '@/domain';
import { es } from '@/i18n/es';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';

/**
 * The circulation card expiration has its own notice in the vehicle record.
 * It is deliberately NOT the "Próximo"/"Vencido" badge: those belong to maintenances.
 */
export function CardExpiryNotice({
  expiresOn,
  today,
}: {
  expiresOn: IsoDate | null;
  today?: IsoDate;
}) {
  if (!expiresOn) return null;
  const t = es.circulationCard.expiry;
  const state = getDueState(expiresOn, today);
  const days = daysUntil(expiresOn, today);
  const date = formatDate(expiresOn);

  const message =
    state === 'overdue'
      ? t.overdue(date)
      : state === 'upcoming'
        ? days === 0
          ? t.today
          : t.upcoming(date, days)
        : t.ok(date);

  return (
    <p
      role={state === 'ok' ? undefined : 'status'}
      className={cn(
        'flex items-start gap-2 rounded-control text-sm',
        state === 'overdue' && 'bg-danger-tint px-3 py-2.5 text-danger-strong',
        state === 'upcoming' && 'border border-danger bg-bg px-3 py-2.5 text-danger',
        state === 'ok' && 'text-muted',
      )}
    >
      {state === 'ok' ? (
        <InfoIcon size={18} className="mt-px" />
      ) : (
        <AlertIcon size={18} className="mt-px" />
      )}
      <span>{message}</span>
    </p>
  );
}
