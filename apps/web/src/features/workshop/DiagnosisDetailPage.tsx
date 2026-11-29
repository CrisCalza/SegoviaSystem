import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { DIAGNOSES_PATH, partPath, purchasePath, vehiclePath, workOrderPath } from '@/app/paths';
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
import {
  formatPurchaseNumber,
  formatWorkOrderNumber,
  type ApproveDiagnosisResult,
  type DiagnosisItem,
} from '@/domain';
import { useEmployees } from '@/features/employees/api';
import { useParts } from '@/features/parts/api';
import { usePurchaseOrders, useStock } from '@/features/purchases/api';
import { useAllVehicles } from '@/features/vehicles/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { formatDate } from '@/lib/format';
import { useDiagnosis, useDiagnosisActions, useDiagnosisItems, useWorkOrders } from './api';
import { DiagnosisStatusBadge } from './WorkshopBadges';

type Dialog = 'approve' | 'reject' | 'delete' | null;

/** /diagnosticos/:id: findings, parts with stock beside them, and approve, reject or delete. */
export function DiagnosisDetailPage() {
  const t = es.workshop.diagnoses;
  const { diagnosisId = '' } = useParams();
  const diagnosis = useDiagnosis(diagnosisId);
  const items = useDiagnosisItems();
  const parts = useParts();
  const stock = useStock();
  const vehicles = useAllVehicles();
  const employees = useEmployees();
  const workOrders = useWorkOrders();
  const purchases = usePurchaseOrders();
  const actions = useDiagnosisActions();
  const canEdit = useCan('diagnoses.edit');
  const canApprove = useCan('diagnoses.approve');
  const canDelete = useCan('diagnoses.delete');
  const toast = useToast();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [dialogError, setDialogError] = useState('');
  const [mechanicId, setMechanicId] = useState('');
  const [reason, setReason] = useState('');
  const [newPart, setNewPart] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [result, setResult] = useState<ApproveDiagnosisResult | null>(null);

  if (diagnosis.isPending || items.isPending || parts.isPending) {
    return (
      <LoadingSkeleton>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-6 h-64 w-full" />
      </LoadingSkeleton>
    );
  }
  if (diagnosis.isError || items.isError || parts.isError) {
    return <ErrorState onRetry={() => void diagnosis.refetch()} />;
  }
  if (!diagnosis.data) {
    return (
      <EmptyState
        title={t.notFoundTitle}
        description={t.notFoundDescription}
        action={
          <Link to={DIAGNOSES_PATH} className="text-primary underline underline-offset-4">
            {t.title}
          </Link>
        }
      />
    );
  }
  const d = diagnosis.data;
  const open = d.status === 'open';
  const editable = open && canEdit;
  const mine = (items.data ?? []).filter((i) => i.diagnosisId === d.id);
  const partOf = (id: string) => parts.data?.find((p) => p.id === id);
  const partLabel = (id: string) => `${partOf(id)?.internalCode ?? ''} · ${partOf(id)?.name ?? ''}`;
  const stockOf = (id: string) => stock.data?.find((s) => s.partId === id)?.stock ?? 0;
  const vehicle = vehicles.data?.find((x) => x.id === d.vehicleId);
  const vehicleLabel = vehicle ? `${vehicle.internalCode} · ${vehicle.plate}` : '';
  const mechanics = (employees.data ?? []).filter((e) => e.isActive && e.roleCode === 'mechanic');
  const workOrder = workOrders.data?.find((w) => w.diagnosisId === d.id);
  const shortagePurchases = (purchases.data ?? []).filter((o) => o.diagnosisId === d.id);
  const fail = (error: unknown) => toast.show(errorMessage(error), 'error');
  const close = () => {
    setDialog(null);
    setDialogError('');
  };

  const columns: TableColumn<DiagnosisItem>[] = [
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
                actions.setItem.mutate(
                  { diagnosisId: d.id, partId: i.partId, quantity: q },
                  { onError: fail },
                );
              }
            }}
          />
        ) : (
          i.quantity
        ),
    },
    {
      key: 'stock',
      header: t.stock,
      align: 'right',
      render: (i) => {
        const missing = i.quantity - stockOf(i.partId);
        return (
          <span className={missing > 0 ? 'font-semibold text-danger' : undefined}>
            {stockOf(i.partId)} · {missing > 0 ? t.short(String(missing)) : t.enough}
          </span>
        );
      },
    },
    ...(editable
      ? [
          {
            key: 'remove',
            header: es.common.actions,
            render: (i: DiagnosisItem) => (
              <Button
                variant="danger-ghost"
                size="sm"
                icon={<TrashIcon />}
                aria-label={t.removeItem(partOf(i.partId)?.name ?? '')}
                onClick={() =>
                  actions.removeItem.mutate(
                    { diagnosisId: d.id, partId: i.partId },
                    { onError: fail },
                  )
                }
              />
            ),
          },
        ]
      : []),
  ];

  async function addItem() {
    try {
      await actions.setItem.mutateAsync({
        diagnosisId: d.id,
        partId: newPart,
        quantity: Number(newQty.replace(',', '.')),
      });
      setNewPart('');
      setNewQty('1');
    } catch (error) {
      fail(error);
    }
  }

  async function approve() {
    try {
      const created = await actions.approve.mutateAsync({ id: d.id, mechanicId });
      setResult(created);
      toast.show(t.approved, 'success');
      close();
    } catch (error) {
      setDialogError(errorMessage(error));
    }
  }

  async function reject() {
    try {
      await actions.reject.mutateAsync({ id: d.id, reason });
      toast.show(t.rejected, 'success');
      close();
    } catch (error) {
      setDialogError(errorMessage(error));
    }
  }

  const purchasesToShow = result
    ? (purchases.data ?? []).filter((o) => result.purchaseOrderIds.includes(o.id))
    : shortagePurchases;
  const workOrderToShow = result
    ? workOrders.data?.find((w) => w.id === result.workOrderId)
    : workOrder;

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: DIAGNOSES_PATH }, { label: vehicleLabel }]}
      />
      <PageHeader
        title={vehicleLabel}
        description={formatDate(d.diagnosedOn)}
        badge={<DiagnosisStatusBadge status={d.status} />}
        actions={
          <div className="flex flex-wrap gap-2">
            {open && canApprove && (
              <>
                <Button onClick={() => setDialog('approve')}>{t.approve}</Button>
                <Button variant="secondary" onClick={() => setDialog('reject')}>
                  {t.reject}
                </Button>
              </>
            )}
            {(open || d.status === 'rejected') && canDelete && (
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
        {(workOrderToShow || purchasesToShow.length > 0 || result) && (
          <Card>
            <h2 className="mb-3 font-display text-section">{t.createdDocs}</h2>
            <ul className="flex flex-col gap-2">
              {workOrderToShow && (
                <li>
                  <Link
                    to={workOrderPath(workOrderToShow.id)}
                    className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {t.workOrderLink(formatWorkOrderNumber(workOrderToShow.number))}
                  </Link>
                </li>
              )}
              {purchasesToShow.map((o) => (
                <li key={o.id}>
                  <Link
                    to={purchasePath(o.id)}
                    className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {t.purchaseLink(formatPurchaseNumber(o.number))}
                  </Link>
                </li>
              ))}
            </ul>
            {result && result.shortagesWithoutSupplier.length > 0 && (
              <p role="status" className="mt-3 text-sm">
                {t.withoutSupplier}{' '}
                {result.shortagesWithoutSupplier
                  .map((s) => `${partLabel(s.partId)} (${s.missing})`)
                  .join(', ')}
              </p>
            )}
          </Card>
        )}
        <Card>
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted">{t.fields.vehicle}</dt>
              <dd>
                <Link
                  to={vehiclePath(d.vehicleId)}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {vehicleLabel}
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t.fields.reportedBy}</dt>
              <dd>{employees.data?.find((e) => e.id === d.reportedBy)?.fullName ?? ''}</dd>
            </div>
            <div>
              <dt className="text-muted">{t.fields.mileageKm}</dt>
              <dd>{d.mileageKm ?? '—'}</dd>
            </div>
            <div className="sm:col-span-3">
              <dt className="text-muted">{t.fields.findings}</dt>
              <dd className="whitespace-pre-line">{d.findings}</dd>
            </div>
            {d.notes && (
              <div className="sm:col-span-3">
                <dt className="text-muted">{t.fields.notes}</dt>
                <dd className="whitespace-pre-line">{d.notes}</dd>
              </div>
            )}
          </dl>
        </Card>
        <Card>
          <h2 className="mb-4 font-display text-section">{t.itemsTitle}</h2>
          {mine.length === 0 ? (
            <p className="text-muted">{t.itemsEmpty}</p>
          ) : (
            <Table
              caption={t.itemsCaption}
              columns={columns}
              rows={mine}
              getRowKey={(i) => i.partId}
            />
          )}
          {editable && (
            <div className="mt-4 grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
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
        open={dialog === 'approve'}
        onClose={close}
        title={t.approveTitle}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              {es.common.cancel}
            </Button>
            <Button
              loading={actions.approve.isPending}
              disabled={!mechanicId}
              onClick={() => void approve()}
            >
              {t.approve}
            </Button>
          </>
        }
      >
        <p className="mb-4 text-sm text-muted">{t.approveHint}</p>
        <Select
          label={t.mechanic}
          required
          placeholder={es.vehicles.select}
          options={mechanics.map((e) => ({ value: e.id, label: e.fullName }))}
          value={mechanicId}
          onChange={(e) => setMechanicId(e.target.value)}
        />
        {dialogError && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {dialogError}
          </p>
        )}
      </Modal>

      <Modal
        open={dialog === 'reject'}
        onClose={close}
        title={t.rejectTitle}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              {es.common.cancel}
            </Button>
            <Button loading={actions.reject.isPending} onClick={() => void reject()}>
              {t.reject}
            </Button>
          </>
        }
      >
        <Textarea
          label={t.rejectReason}
          required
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
        message={t.deleteMessage}
        confirmLabel={t.delete}
        destructive
        loading={actions.remove.isPending}
        onCancel={close}
        onConfirm={() =>
          actions.remove.mutate(d.id, {
            onSuccess: () => {
              toast.show(t.deleted, 'success');
              navigate(DIAGNOSES_PATH);
            },
            onError: (error) => {
              close();
              fail(error);
            },
          })
        }
      />
    </>
  );
}
