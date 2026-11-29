import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  NEW_PURCHASE_PATH,
  WORK_ORDERS_PATH,
  diagnosisPath,
  partPath,
  vehiclePath,
} from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Breadcrumbs,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingSkeleton,
  Modal,
  PlusIcon,
  Select,
  Skeleton,
  Table,
  Textarea,
  TrashIcon,
  useToast,
  type TableColumn,
} from '@/components/ui';
import { RuleError } from '@/data';
import { formatWorkOrderNumber, type WorkOrderItem } from '@/domain';
import { useEmployees } from '@/features/employees/api';
import { useParts } from '@/features/parts/api';
import { useLastPrices, useStock } from '@/features/purchases/api';
import { useAllVehicles } from '@/features/vehicles/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { formatDate, formatUsd } from '@/lib/format';
import { useWorkOrder, useWorkOrderActions, useWorkOrderItems } from './api';
import { WorkOrderStatusBadge } from './WorkshopBadges';

type Dialog = 'close' | 'cancel' | 'delete' | null;

/** The JSON list close_work_order puts in insufficient_stock's detail, or []. */
function shortagesOf(error: unknown): Array<{ partId: string; missing: number }> {
  if (!(error instanceof RuleError) || error.code !== 'insufficient_stock' || !error.detail) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(error.detail);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((x: unknown) => {
      if (typeof x !== 'object' || x === null) return [];
      const r = x as Record<string, unknown>;
      return typeof r.part_id === 'string'
        ? [{ partId: r.part_id, missing: Number(r.missing) }]
        : [];
    });
  } catch {
    return [];
  }
}

/** /ordenes-de-trabajo/:id: origin, items with stock, computed cost and the actions. */
export function WorkOrderDetailPage() {
  const t = es.workshop.workOrders;
  const { workOrderId = '' } = useParams();
  const order = useWorkOrder(workOrderId);
  const items = useWorkOrderItems();
  const parts = useParts();
  const stock = useStock();
  const lastPrices = useLastPrices();
  const vehicles = useAllVehicles();
  const employees = useEmployees();
  const actions = useWorkOrderActions();
  const canEdit = useCan('workorders.edit');
  const canClose = useCan('workorders.close');
  const canCancel = useCan('workorders.cancel');
  const canDelete = useCan('workorders.delete');
  const canBuy = useCan('purchases.create');
  const toast = useToast();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [dialogError, setDialogError] = useState('');
  const [shortages, setShortages] = useState<Array<{ partId: string; missing: number }>>([]);
  const [mileage, setMileage] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [reason, setReason] = useState('');
  const [newPart, setNewPart] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newCost, setNewCost] = useState('');

  if (order.isPending || items.isPending || parts.isPending) {
    return (
      <LoadingSkeleton>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-6 h-64 w-full" />
      </LoadingSkeleton>
    );
  }
  if (order.isError || items.isError || parts.isError) {
    return <ErrorState onRetry={() => void order.refetch()} />;
  }
  if (!order.data) {
    return (
      <EmptyState
        title={t.notFoundTitle}
        description={t.notFoundDescription}
        action={
          <Link to={WORK_ORDERS_PATH} className="text-primary underline underline-offset-4">
            {t.title}
          </Link>
        }
      />
    );
  }
  const w = order.data;
  const number = formatWorkOrderNumber(w.number);
  const active = w.status === 'open' || w.status === 'in_progress';
  const editable = active && canEdit;
  const mine = (items.data ?? []).filter((i) => i.workOrderId === w.id);
  const partOf = (id: string) => parts.data?.find((p) => p.id === id);
  const partLabel = (id: string) => `${partOf(id)?.internalCode ?? ''} · ${partOf(id)?.name ?? ''}`;
  const stockOf = (id: string) => stock.data?.find((s) => s.partId === id)?.stock ?? 0;
  const total = mine.reduce((sum, i) => sum + i.quantity * i.unitCost, 0);
  const vehicle = vehicles.data?.find((x) => x.id === w.vehicleId);
  const vehicleLabel = vehicle ? `${vehicle.internalCode} · ${vehicle.plate}` : '';
  const lastPrice = newPart
    ? lastPrices.data?.find((p) => p.partId === newPart)?.unitPrice
    : undefined;
  const fail = (error: unknown) => toast.show(errorMessage(error), 'error');
  const closeDialog = () => {
    setDialog(null);
    setDialogError('');
    setShortages([]);
  };
  const missingOf = (i: WorkOrderItem) => i.quantity - stockOf(i.partId);
  const short = active ? mine.filter((i) => missingOf(i) > 0) : [];

  const columns: TableColumn<WorkOrderItem>[] = [
    {
      key: 'part',
      header: t.part,
      primary: true,
      render: (i) => (
        <Link
          to={partPath(i.partId)}
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          {partLabel(i.partId)}
        </Link>
      ),
    },
    {
      key: 'qty',
      header: t.quantity,
      align: 'right',
      render: (i) =>
        editable ? (
          <input
            aria-label={`${t.quantity} ${partOf(i.partId)?.name ?? ''}`}
            defaultValue={i.quantity}
            inputMode="decimal"
            className="h-touch w-24 rounded-control border border-control-border bg-bg px-2 text-right"
            onBlur={(e) => {
              const q = Number(e.target.value.replace(',', '.'));
              if (q > 0 && q !== i.quantity) {
                actions.updateItem.mutate({ id: i.id, input: { quantity: q } }, { onError: fail });
              }
            }}
          />
        ) : (
          i.quantity
        ),
    },
    { key: 'cost', header: t.unitCost, align: 'right', render: (i) => formatUsd(i.unitCost) },
    {
      key: 'sub',
      header: t.subtotal,
      align: 'right',
      render: (i) => formatUsd(i.quantity * i.unitCost),
    },
    {
      key: 'stock',
      header: t.stock,
      align: 'right',
      hideOnMobile: true,
      render: (i) => (
        <span className={active && missingOf(i) > 0 ? 'font-semibold text-danger' : undefined}>
          {stockOf(i.partId)}
        </span>
      ),
    },
    ...(editable
      ? [
          {
            key: 'remove',
            header: es.common.actions,
            render: (i: WorkOrderItem) => (
              <Button
                variant="danger-ghost"
                size="sm"
                icon={<TrashIcon />}
                aria-label={t.removeItem(partOf(i.partId)?.name ?? '')}
                onClick={() => actions.removeItem.mutate(i.id, { onError: fail })}
              />
            ),
          },
        ]
      : []),
  ];

  async function addItem() {
    try {
      await actions.addItem.mutateAsync({
        workOrderId: w.id,
        partId: newPart,
        quantity: Number(newQty.replace(',', '.')),
        ...(newCost.trim() && { unitCost: Number(newCost.replace(',', '.')) }),
      });
      setNewPart('');
      setNewQty('1');
      setNewCost('');
    } catch (error) {
      fail(error);
    }
  }

  async function closeOrder() {
    try {
      await actions.close.mutateAsync({
        id: w.id,
        mileageKm: Number(mileage),
        notes: closeNotes.trim() || null,
      });
      toast.show(t.closed(number), 'success');
      closeDialog();
    } catch (error) {
      setShortages(shortagesOf(error));
      setDialogError(errorMessage(error));
    }
  }

  async function cancelOrder() {
    try {
      await actions.cancel.mutateAsync({ id: w.id, reason });
      toast.show(t.cancelled(number), 'success');
      closeDialog();
    } catch (error) {
      setDialogError(errorMessage(error));
    }
  }

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: WORK_ORDERS_PATH }, { label: number }]}
      />
      <PageHeader
        title={number}
        description={vehicleLabel}
        badge={<WorkOrderStatusBadge status={w.status} />}
        actions={
          <div className="flex flex-wrap gap-2">
            {w.status === 'open' && canEdit && (
              <Button
                variant="secondary"
                loading={actions.start.isPending}
                onClick={() =>
                  actions.start.mutate(w.id, {
                    onSuccess: () => toast.show(t.started(number), 'success'),
                    onError: fail,
                  })
                }
              >
                {t.start}
              </Button>
            )}
            {active && canClose && (
              <Button
                onClick={() => {
                  setMileage(String(vehicle?.mileageKm ?? ''));
                  setDialog('close');
                }}
              >
                {t.close}
              </Button>
            )}
            {active && canCancel && (
              <Button variant="secondary" onClick={() => setDialog('cancel')}>
                {t.cancel}
              </Button>
            )}
            {(w.status === 'open' || w.status === 'cancelled') && canDelete && (
              <Button
                variant="danger-outline"
                icon={<TrashIcon />}
                onClick={() => setDialog('delete')}
              >
                {t.delete}
              </Button>
            )}
          </div>
        }
      />
      <div className="flex flex-col gap-6">
        <Card>
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted">{t.fields.vehicle}</dt>
              <dd>
                <Link
                  to={vehiclePath(w.vehicleId)}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {vehicleLabel}
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t.fields.mechanic}</dt>
              <dd>{employees.data?.find((e) => e.id === w.mechanicId)?.fullName ?? ''}</dd>
            </div>
            <div>
              <dt className="text-muted">{t.fields.origin}</dt>
              <dd>
                {w.diagnosisId ? (
                  <Link
                    to={diagnosisPath(w.diagnosisId)}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {t.originDiagnosis}
                  </Link>
                ) : w.maintenanceId ? (
                  <Link
                    to={vehiclePath(w.vehicleId)}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {t.originMaintenance}
                  </Link>
                ) : (
                  t.originManual
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t.fields.openedOn}</dt>
              <dd>{formatDate(w.openedOn)}</dd>
            </div>
            <div>
              <dt className="text-muted">{t.fields.closedOn}</dt>
              <dd>{w.closedOn ? formatDate(w.closedOn) : '—'}</dd>
            </div>
            <div>
              <dt className="text-muted">{t.fields.mileageKm}</dt>
              <dd>{w.mileageKm ?? '—'}</dd>
            </div>
            {w.description && (
              <div className="sm:col-span-3">
                <dt className="text-muted">{t.fields.description}</dt>
                <dd className="whitespace-pre-line">{w.description}</dd>
              </div>
            )}
            {w.notes && (
              <div className="sm:col-span-3">
                <dt className="text-muted">{t.fields.notes}</dt>
                <dd className="whitespace-pre-line">{w.notes}</dd>
              </div>
            )}
          </dl>
        </Card>
        <Card>
          <h2 className="mb-4 font-display text-section">{t.itemsTitle}</h2>
          {mine.length === 0 ? (
            <p className="text-muted">{t.itemsEmpty}</p>
          ) : (
            <Table caption={t.itemsCaption} columns={columns} rows={mine} getRowKey={(i) => i.id} />
          )}
          <p className="mt-4 text-right font-semibold">
            {t.total}: {formatUsd(total)}
          </p>
          {short.map((i) => (
            <div
              key={i.id}
              role="status"
              className="mt-3 flex flex-wrap items-center gap-3 rounded-control bg-surface p-3 text-sm"
            >
              <span className="min-w-0 flex-1">
                {t.notEnough(partOf(i.partId)?.name ?? '', String(missingOf(i)))}
              </span>
              {canBuy && (
                <Link
                  to={`${NEW_PURCHASE_PATH}?repuesto=${i.partId}&cantidad=${missingOf(i)}`}
                  className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline"
                >
                  {t.createPurchase}
                </Link>
              )}
            </div>
          ))}
          {editable && (
            <div className="mt-4 grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
              <Select
                label={t.part}
                placeholder={es.vehicles.select}
                options={(parts.data ?? [])
                  .filter((p) => p.isActive && !mine.some((i) => i.partId === p.id))
                  .map((p) => ({
                    value: p.id,
                    label: `${p.internalCode} · ${p.name} (${t.stock}: ${stockOf(p.id)})`,
                  }))}
                value={newPart}
                onChange={(e) => setNewPart(e.target.value)}
              />
              <Input
                label={t.quantity}
                inputMode="decimal"
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
              />
              <Input
                label={t.unitCost}
                inputMode="decimal"
                value={newCost}
                placeholder={lastPrice !== undefined ? String(lastPrice) : '0'}
                hint={t.costHint}
                onChange={(e) => setNewCost(e.target.value)}
              />
              <Button
                variant="secondary"
                icon={<PlusIcon />}
                disabled={!newPart}
                onClick={() => void addItem()}
              >
                {t.addItem}
              </Button>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={dialog === 'close'}
        onClose={closeDialog}
        title={t.closeTitle}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>
              {es.common.cancel}
            </Button>
            <Button
              loading={actions.close.isPending}
              disabled={mileage.trim() === ''}
              onClick={() => void closeOrder()}
            >
              {t.close}
            </Button>
          </>
        }
      >
        <p className="mb-4 text-sm text-muted">{t.closeHint}</p>
        <div className="flex flex-col gap-4">
          <Input
            label={t.fields.mileageKm}
            required
            inputMode="numeric"
            value={mileage}
            onChange={(e) => setMileage(e.target.value.replace(/\D/g, ''))}
          />
          <Textarea
            label={t.closeNotes}
            rows={2}
            value={closeNotes}
            onChange={(e) => setCloseNotes(e.target.value)}
          />
        </div>
        {dialogError && (
          <div role="alert" className="mt-3 text-sm text-danger">
            <p>{shortages.length > 0 ? t.shortageTitle : dialogError}</p>
            {shortages.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {shortages.map((s) => (
                  <li key={s.partId}>{t.shortageLine(partLabel(s.partId), String(s.missing))}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={dialog === 'cancel'}
        onClose={closeDialog}
        title={t.cancelTitle}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>
              {es.common.cancel}
            </Button>
            <Button loading={actions.cancel.isPending} onClick={() => void cancelOrder()}>
              {t.cancel}
            </Button>
          </>
        }
      >
        <Textarea
          label={t.cancelReason}
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        {dialogError && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {dialogError}
          </p>
        )}
      </Modal>

      <ConfirmDialog
        open={dialog === 'delete'}
        title={t.deleteTitle}
        message={t.deleteMessage(number)}
        confirmLabel={t.delete}
        destructive
        loading={actions.remove.isPending}
        onCancel={closeDialog}
        onConfirm={() =>
          actions.remove.mutate(w.id, {
            onSuccess: () => {
              toast.show(t.deleted(number), 'success');
              navigate(WORK_ORDERS_PATH);
            },
            onError: (error) => {
              closeDialog();
              fail(error);
            },
          })
        }
      />
    </>
  );
}
