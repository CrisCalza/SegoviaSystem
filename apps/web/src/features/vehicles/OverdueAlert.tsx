import { useState } from 'react';
import { AlertIcon, Button, CheckIcon } from '@/components/ui';
import type { Maintenance, Vehicle } from '@/domain';
import { CompleteMaintenanceModal } from '@/features/maintenances/CompleteMaintenanceModal';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { formatDate } from '@/lib/format';

/**
 * Light red notice on top of the record when a maintenance is overdue. "Marcar como hecho" opens
 * the existing completion window for the oldest one.
 */
export function OverdueAlert({
  vehicle,
  overdue,
  onMarkDone,
}: {
  vehicle: Vehicle;
  overdue: Maintenance[];
  /** Replaces the completion window (used by the /diseno style guide, which must not change data). */
  onMarkDone?: (maintenance: Maintenance) => void;
}) {
  const t = es.vehicles.detail;
  const [completing, setCompleting] = useState<Maintenance | null>(null);
  const canComplete = useCan('maintenances.edit');
  const [first] = overdue;
  if (!first) return null;

  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card border border-danger-tint bg-danger-tint p-4 text-danger-strong">
      <AlertIcon size={22} className="shrink-0" />
      <p role="status" className="min-w-0 flex-[1_1_16rem] text-sm">
        <span className="font-semibold">
          {t.overdueAlert(first.title, formatDate(first.scheduledOn))}
        </span>
        {overdue.length > 1 && <> {t.overdueMore(overdue.length - 1)}</>}
      </p>
      {canComplete && (
        <Button
          variant="danger"
          size="sm"
          icon={<CheckIcon size={18} />}
          onClick={() => (onMarkDone ? onMarkDone(first) : setCompleting(first))}
        >
          {t.markDone}
        </Button>
      )}
      <CompleteMaintenanceModal
        vehicle={vehicle}
        maintenance={completing}
        onClose={() => setCompleting(null)}
      />
    </div>
  );
}
