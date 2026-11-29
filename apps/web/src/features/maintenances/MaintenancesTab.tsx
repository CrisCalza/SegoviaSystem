import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Button,
  CheckIcon,
  CloseIcon,
  ConfirmDialog,
  EditIcon,
  EmptyState,
  ErrorState,
  TableSkeleton,
  PlusIcon,
  Switch,
  Table,
  TrashIcon,
  useToast,
  type TableColumn,
} from '@/components/ui';
import type { Maintenance, Vehicle } from '@/domain';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { daysBetween, todayIso } from '@/lib/calendar';
import { errorMessage } from '@/lib/error-message';
import { formatDate, formatKm, formatUsd } from '@/lib/format';
import { useCancelMaintenance, useDeleteMaintenance, useMaintenancesByVehicle } from './api';
import { CompleteMaintenanceModal } from './CompleteMaintenanceModal';
import { CreateMaintenanceOrderModal } from '@/features/workshop/CreateMaintenanceOrderModal';
import { getMaintenanceState } from './dates';
import { arrangeMaintenances } from './maintenance-list';
import { MaintenanceStatusBadge } from './MaintenanceStatusBadge';
import { ScheduleMaintenanceModal } from './ScheduleMaintenanceModal';

const t = es.maintenances;

/** Overdue rows red, due-within-15-days rows amber (table rows and mobile cards). */
function rowHighlight(m: Maintenance, today: string): string | undefined {
  const state = getMaintenanceState(m, today);
  if (state === 'overdue') return 'bg-danger-tint shadow-[inset_3px_0_0_var(--color-danger)]';
  if (state === 'due_soon') return 'shadow-[inset_3px_0_0_var(--color-danger)]';
  return undefined;
}

function detailText(m: Maintenance, today: string): string {
  if (m.status === 'completed') {
    const parts = [t.doneOn(formatDate(m.completedOn ?? m.scheduledOn))];
    if (m.mileageKm !== null) parts.push(formatKm(m.mileageKm));
    if (m.costUsd !== null) parts.push(formatUsd(m.costUsd));
    return parts.join(' · ');
  }
  const repeat = m.recurrence ? t.repeatsEvery(m.recurrence.every) : t.noRepeat;
  if (m.status === 'cancelled') return repeat;
  const days = daysBetween(today, m.scheduledOn);
  const when = days < 0 ? t.daysLate(-days) : t.daysLeft(days);
  return `${when} · ${repeat}`;
}

function buildColumns(today: string): TableColumn<Maintenance>[] {
  return [
    {
      key: 'title',
      header: t.columns.title,
      primary: true,
      render: (m) => (
        <span className="flex flex-col">
          <span className="font-medium">{m.title}</span>
          {m.description && <span className="text-xs font-normal text-muted">{m.description}</span>}
          {(m.completionNotes ?? m.notes) && (
            <span className="text-xs font-normal text-muted italic">
              {m.completionNotes ?? m.notes}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'scheduledOn',
      header: t.columns.scheduledOn,
      render: (m) => <span className="whitespace-nowrap">{formatDate(m.scheduledOn)}</span>,
    },
    {
      key: 'status',
      header: t.columns.status,
      render: (m) => <MaintenanceStatusBadge state={getMaintenanceState(m, today)} />,
    },
    { key: 'detail', header: t.columns.detail, render: (m) => detailText(m, today) },
  ];
}

type Dialog =
  | { kind: 'none' }
  | { kind: 'schedule'; maintenance: Maintenance | null; key: number }
  | { kind: 'complete'; maintenance: Maintenance }
  | { kind: 'cancel'; maintenance: Maintenance }
  | { kind: 'workOrder'; maintenance: Maintenance }
  | { kind: 'delete'; maintenance: Maintenance };

/** "Mantenimientos" tab of the vehicle record. */
export function MaintenancesTab({ vehicle }: { vehicle: Vehicle }) {
  const today = todayIso();
  const query = useMaintenancesByVehicle(vehicle.id);
  const [params, setParams] = useSearchParams();
  const showHistory = params.get('historial') === '1';
  const [dialog, setDialog] = useState<Dialog>({ kind: 'none' });
  const close = () => setDialog({ kind: 'none' });

  const columns = useMemo(() => buildColumns(today), [today]);
  const arranged = useMemo(
    () => (query.data ? arrangeMaintenances(query.data, today, showHistory) : null),
    [query.data, today, showHistory],
  );

  const setShowHistory = (on: boolean) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (on) next.set('historial', '1');
        else next.delete('historial');
        return next;
      },
      { replace: true },
    );

  const scheduleButton = (
    <Button
      icon={<PlusIcon />}
      onClick={() => setDialog({ kind: 'schedule', maintenance: null, key: Date.now() })}
    >
      {t.schedule}
    </Button>
  );

  const canDelete = useCan('maintenances.delete');
  const canOrder = useCan('workorders.create') && vehicle.status !== 'out_of_service';
  const actions = (m: Maintenance) =>
    m.status === 'scheduled' ? (
      <>
        <Button
          variant="secondary"
          size="sm"
          icon={<CheckIcon size={18} />}
          aria-label={t.actions.completeNamed(m.title)}
          onClick={() => setDialog({ kind: 'complete', maintenance: m })}
        >
          {t.actions.complete}
        </Button>
        {canOrder && (
          <Button
            variant="secondary"
            size="sm"
            aria-label={es.workshop.maintenanceOrder.actionNamed(m.title)}
            onClick={() => setDialog({ kind: 'workOrder', maintenance: m })}
          >
            {es.workshop.maintenanceOrder.action}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="w-touch px-0"
          aria-label={t.actions.edit(m.title)}
          icon={<EditIcon size={18} />}
          onClick={() => setDialog({ kind: 'schedule', maintenance: m, key: Date.now() })}
        />
        <Button
          variant="ghost"
          size="sm"
          className="w-touch px-0"
          aria-label={t.actions.cancel(m.title)}
          icon={<CloseIcon size={18} />}
          onClick={() => setDialog({ kind: 'cancel', maintenance: m })}
        />
        {canDelete && (
          <DeleteButton m={m} onClick={() => setDialog({ kind: 'delete', maintenance: m })} />
        )}
      </>
    ) : canDelete ? (
      <DeleteButton m={m} onClick={() => setDialog({ kind: 'delete', maintenance: m })} />
    ) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Switch label={t.showHistory} checked={showHistory} onChange={setShowHistory} />
        {scheduleButton}
      </div>

      {query.isPending ? (
        <TableSkeleton rows={3} />
      ) : query.isError || !arranged ? (
        <ErrorState onRetry={() => query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} action={scheduleButton} />
      ) : (
        <>
          {arranged.open.length === 0 ? (
            <EmptyState title={t.noOpenTitle} description={t.noOpenDescription} />
          ) : (
            <Table
              caption={t.tableCaption(vehicle.plate)}
              columns={columns}
              rows={arranged.open}
              getRowKey={(m) => m.id}
              getRowClassName={(m) => rowHighlight(m, today)}
              actions={actions}
              dense
            />
          )}
          {showHistory && arranged.history.length > 0 && (
            <section aria-labelledby="maintenance-history" className="flex flex-col gap-3">
              <h3 id="maintenance-history" className="text-lg">
                {t.historyHeading}
              </h3>
              <Table
                caption={`${t.historyHeading} · ${t.tableCaption(vehicle.plate)}`}
                columns={columns}
                rows={arranged.history}
                getRowKey={(m) => m.id}
                actions={actions}
                dense
              />
            </section>
          )}
        </>
      )}

      {dialog.kind === 'schedule' && (
        <ScheduleMaintenanceModal
          key={dialog.key}
          open
          vehicleId={vehicle.id}
          maintenance={dialog.maintenance}
          onClose={close}
        />
      )}
      <CompleteMaintenanceModal
        vehicle={vehicle}
        maintenance={dialog.kind === 'complete' ? dialog.maintenance : null}
        onClose={close}
      />
      <CreateMaintenanceOrderModal
        maintenance={dialog.kind === 'workOrder' ? dialog.maintenance : null}
        onClose={close}
      />
      <CancelDialog
        maintenance={dialog.kind === 'cancel' ? dialog.maintenance : null}
        onClose={close}
      />
      <DeleteDialog
        maintenance={dialog.kind === 'delete' ? dialog.maintenance : null}
        onClose={close}
      />
    </div>
  );
}

function DeleteButton({ m, onClick }: { m: Maintenance; onClick: () => void }) {
  return (
    <Button
      variant="danger-ghost"
      size="sm"
      className="w-touch px-0"
      aria-label={t.actions.remove(m.title)}
      icon={<TrashIcon size={18} />}
      onClick={onClick}
    />
  );
}

function CancelDialog({
  maintenance,
  onClose,
}: {
  maintenance: Maintenance | null;
  onClose: () => void;
}) {
  const cancel = useCancelMaintenance();
  const toast = useToast();
  return (
    <ConfirmDialog
      open={maintenance !== null}
      title={maintenance ? t.cancel.title(maintenance.title) : ''}
      message={maintenance?.recurrence ? t.cancel.messageRepeating : t.cancel.message}
      confirmLabel={t.cancel.confirm}
      cancelLabel={t.cancel.keep}
      destructive
      loading={cancel.isPending}
      onCancel={onClose}
      onConfirm={() =>
        maintenance &&
        cancel.mutate(maintenance.id, {
          onSuccess: () => {
            toast.show(t.cancel.done, 'success');
            onClose();
          },
          onError: (e) => toast.show(errorMessage(e), 'error'),
        })
      }
    />
  );
}

function DeleteDialog({
  maintenance,
  onClose,
}: {
  maintenance: Maintenance | null;
  onClose: () => void;
}) {
  const remove = useDeleteMaintenance();
  const toast = useToast();
  return (
    <ConfirmDialog
      open={maintenance !== null}
      title={maintenance ? t.remove.title(maintenance.title) : ''}
      message={t.remove.message}
      confirmLabel={es.common.delete}
      destructive
      loading={remove.isPending}
      onCancel={onClose}
      onConfirm={() =>
        maintenance &&
        remove.mutate(maintenance.id, {
          onSuccess: () => {
            toast.show(t.remove.done, 'success');
            onClose();
          },
          onError: (e) => toast.show(errorMessage(e), 'error'),
        })
      }
    />
  );
}
