import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { PURCHASES_PATH, partPath, supplierPath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Breadcrumbs,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FileIcon,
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
import { formatPurchaseNumber, type PurchaseOrderFile, type PurchaseOrderItem } from '@/domain';
import { FilePreviewModal } from '@/features/files/FilePreviewModal';
import { FILE_ACCEPT, validateUploadFile } from '@/features/files/file-rules';
import { useParts } from '@/features/parts/api';
import { useSetSupplierPart, useSupplierParts, useSuppliers } from '@/features/suppliers/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { todayIso } from '@/lib/calendar';
import { errorMessage } from '@/lib/error-message';
import { formatDate, formatUsd } from '@/lib/format';
import {
  useLastPrices,
  usePurchaseActions,
  usePurchaseFiles,
  usePurchaseItems,
  usePurchaseOrder,
  useStock,
} from './api';
import { PurchaseStatusBadge } from './PurchaseStatusBadge';

type Dialog = 'send' | 'receive' | 'cancel' | 'delete' | null;

/** /compras/:id: header, items (editable in draft), files, computed total and the actions. */
export function PurchaseDetailPage() {
  const t = es.purchases;
  const { purchaseId = '' } = useParams();
  const order = usePurchaseOrder(purchaseId);
  const items = usePurchaseItems();
  const files = usePurchaseFiles(purchaseId);
  const parts = useParts();
  const stock = useStock();
  const suppliers = useSuppliers();
  const supplierParts = useSupplierParts();
  const lastPrices = useLastPrices();
  const actions = usePurchaseActions();
  const registerPart = useSetSupplierPart();
  const canEdit = useCan('purchases.edit');
  const canReceive = useCan('purchases.receive');
  const canCancel = useCan('purchases.cancel');
  const canDelete = useCan('purchases.delete');
  const canUpload = useCan('files.upload');
  const canRemoveFile = useCan('files.delete');
  const canManageSuppliers = useCan('suppliers.manage');
  const toast = useToast();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [preview, setPreview] = useState<PurchaseOrderFile | null>(null);
  const [newPart, setNewPart] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newPrice, setNewPrice] = useState('');
  const [orderedOn, setOrderedOn] = useState(todayIso());
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayIso());
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
  const [reason, setReason] = useState('');
  const [dialogError, setDialogError] = useState('');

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
          <Link to={PURCHASES_PATH} className="text-primary underline underline-offset-4">
            {t.title}
          </Link>
        }
      />
    );
  }
  const o = order.data;
  const number = formatPurchaseNumber(o.number);
  const draft = o.status === 'draft';
  const mine = (items.data ?? []).filter((i) => i.purchaseOrderId === o.id);
  const partOf = (id: string) => parts.data?.find((p) => p.id === id);
  const stockOf = (id: string) => stock.data?.find((s) => s.partId === id)?.stock ?? 0;
  const total = mine.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
  const listed = (partId: string) =>
    supplierParts.data?.find((p) => p.supplierId === o.supplierId && p.partId === partId);
  const proposal = (partId: string) => {
    const list = listed(partId)?.listPrice;
    if (list !== null && list !== undefined) return { price: list, source: t.priceFromList };
    const last = lastPrices.data?.find((p) => p.partId === partId)?.unitPrice;
    return last !== undefined ? { price: last, source: t.priceFromLast } : null;
  };
  const fail = (error: unknown) => toast.show(errorMessage(error), 'error');
  const close = () => {
    setDialog(null);
    setDialogError('');
  };

  const columns: TableColumn<PurchaseOrderItem>[] = [
    {
      key: 'part',
      header: t.part,
      primary: true,
      render: (i) => (
        <Link
          to={partPath(i.partId)}
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          {partOf(i.partId)?.internalCode} · {partOf(i.partId)?.name}
        </Link>
      ),
    },
    {
      key: 'qty',
      header: t.quantity,
      align: 'right',
      render: (i) =>
        draft && canEdit ? (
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
    { key: 'price', header: t.unitPrice, align: 'right', render: (i) => formatUsd(i.unitPrice) },
    {
      key: 'sub',
      header: t.subtotal,
      align: 'right',
      render: (i) => formatUsd(i.quantity * i.unitPrice),
    },
    {
      key: 'stock',
      header: t.stock,
      align: 'right',
      hideOnMobile: true,
      render: (i) => stockOf(i.partId),
    },
    ...(draft && canEdit
      ? [
          {
            key: 'remove',
            header: es.common.actions,
            render: (i: PurchaseOrderItem) => (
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

  const chosenProposal = newPart ? proposal(newPart) : null;
  const notSold = newPart !== '' && !listed(newPart);

  async function addItem() {
    try {
      await actions.addItem.mutateAsync({
        purchaseOrderId: o.id,
        partId: newPart,
        quantity: Number(newQty.replace(',', '.')),
        unitPrice: Number((newPrice || String(chosenProposal?.price ?? 0)).replace(',', '.')),
      });
      setNewPart('');
      setNewQty('1');
      setNewPrice('');
    } catch (error) {
      fail(error);
    }
  }

  async function run(action: () => Promise<unknown>, done: string) {
    try {
      await action();
      toast.show(done, 'success');
      close();
    } catch (error) {
      setDialogError(errorMessage(error));
    }
  }

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: PURCHASES_PATH }, { label: number }]}
      />
      <PageHeader
        title={number}
        description={suppliers.data?.find((s) => s.id === o.supplierId)?.name}
        badge={<PurchaseStatusBadge status={o.status} />}
        actions={
          <div className="flex flex-wrap gap-2">
            {draft && canEdit && (
              <Button onClick={() => setDialog('send')}>{t.actions.send}</Button>
            )}
            {o.status === 'sent' && canReceive && (
              <Button onClick={() => setDialog('receive')}>{t.actions.receive}</Button>
            )}
            {(draft || o.status === 'sent') && canCancel && (
              <Button variant="secondary" onClick={() => setDialog('cancel')}>
                {t.actions.cancel}
              </Button>
            )}
            {(draft || o.status === 'cancelled') && canDelete && (
              <Button
                variant="danger-outline"
                icon={<TrashIcon />}
                onClick={() => setDialog('delete')}
              >
                {t.actions.delete}
              </Button>
            )}
          </div>
        }
      />
      <div className="flex flex-col gap-6">
        <Card>
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted">{t.fields.supplier}</dt>
              <dd>
                <Link
                  to={supplierPath(o.supplierId)}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {suppliers.data?.find((s) => s.id === o.supplierId)?.name}
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t.orderedOn}</dt>
              <dd>{o.orderedOn ? formatDate(o.orderedOn) : '—'}</dd>
            </div>
            <div>
              <dt className="text-muted">{t.invoice}</dt>
              <dd>
                {o.invoiceNumber
                  ? `${o.invoiceNumber}${o.receivedOn ? ` · ${t.receivedOn} ${formatDate(o.receivedOn)}` : ''}`
                  : '—'}
              </dd>
            </div>
            {o.notes && (
              <div className="sm:col-span-3">
                <dt className="text-muted">{t.fields.notes}</dt>
                <dd className="whitespace-pre-line">{o.notes}</dd>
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
          {draft && canEdit && (
            <div className="mt-4 flex flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
                <Select
                  label={t.part}
                  placeholder={es.vehicles.select}
                  options={(parts.data ?? [])
                    .filter((p) => p.isActive && !mine.some((i) => i.partId === p.id))
                    .map((p) => ({ value: p.id, label: `${p.internalCode} · ${p.name}` }))}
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
                  label={t.unitPrice}
                  inputMode="decimal"
                  value={newPrice}
                  placeholder={chosenProposal ? String(chosenProposal.price) : ''}
                  hint={chosenProposal ? t.priceHint(chosenProposal.source) : undefined}
                  onChange={(e) => setNewPrice(e.target.value)}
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
              {notSold && (
                <div
                  role="status"
                  className="flex flex-wrap items-center gap-3 rounded-control bg-surface p-3 text-sm"
                >
                  <span className="min-w-0 flex-1">{t.notSoldWarning}</span>
                  {canManageSuppliers && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        registerPart.mutate(
                          {
                            supplierId: o.supplierId,
                            partId: newPart,
                            supplierPartCode: null,
                            listPrice: newPrice ? Number(newPrice.replace(',', '.')) : null,
                            listPriceOn: todayIso(),
                            leadTimeDays: null,
                          },
                          { onSuccess: () => toast.show(t.registered, 'success'), onError: fail },
                        )
                      }
                    >
                      {t.registerSupplierPart}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-section">{t.filesTitle}</h2>
            {canUpload && (
              <>
                <Button
                  variant="secondary"
                  icon={<PlusIcon />}
                  onClick={() => fileInput.current?.click()}
                >
                  {t.addFile}
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  accept={FILE_ACCEPT}
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    const problem = validateUploadFile(file);
                    if (problem) return toast.show(problem, 'error');
                    actions.addFile.mutate(
                      { orderId: o.id, file, kind: 'invoice' },
                      { onError: fail },
                    );
                  }}
                />
              </>
            )}
          </div>
          {(files.data ?? []).length === 0 ? (
            <p className="text-muted">{t.filesEmpty}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {(files.data ?? []).map((f) => (
                <li
                  key={f.id}
                  className="flex items-center gap-3 rounded-control border border-border p-3"
                >
                  <FileIcon size={20} className="text-muted" />
                  <button
                    type="button"
                    className="min-h-touch min-w-0 flex-1 truncate text-left font-medium text-primary underline-offset-4 hover:underline"
                    aria-label={t.openFile(f.file.fileName)}
                    onClick={() => setPreview(f)}
                  >
                    {f.file.fileName}
                  </button>
                  {canRemoveFile && (
                    <Button
                      variant="danger-ghost"
                      size="sm"
                      icon={<TrashIcon />}
                      aria-label={t.removeFile(f.file.fileName)}
                      onClick={() => actions.removeFile.mutate(f.id, { onError: fail })}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <FilePreviewModal file={preview?.file ?? null} onClose={() => setPreview(null)} />

      <Modal
        open={dialog === 'send'}
        onClose={close}
        title={t.actions.sendTitle}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              {es.common.cancel}
            </Button>
            <Button
              loading={actions.send.isPending}
              onClick={() =>
                void run(() => actions.send.mutateAsync({ id: o.id, orderedOn }), t.sent(number))
              }
            >
              {t.actions.send}
            </Button>
          </>
        }
      >
        <Input
          label={t.orderedOn}
          type="date"
          required
          value={orderedOn}
          onChange={(e) => setOrderedOn(e.target.value)}
        />
        {dialogError && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {dialogError}
          </p>
        )}
      </Modal>

      <Modal
        open={dialog === 'receive'}
        onClose={close}
        title={t.actions.receiveTitle}
        description={t.actions.receiveHint}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              {es.common.cancel}
            </Button>
            <Button
              loading={actions.receive.isPending}
              onClick={() =>
                void (async () => {
                  try {
                    if (invoiceFile) {
                      const problem = validateUploadFile(invoiceFile);
                      if (problem) return setDialogError(problem);
                      await actions.addFile.mutateAsync({
                        orderId: o.id,
                        file: invoiceFile,
                        kind: 'invoice',
                      });
                    }
                    const count = await actions.receive.mutateAsync({
                      id: o.id,
                      invoiceNumber,
                      invoiceDate: invoiceDate || null,
                    });
                    toast.show(t.received(number, count), 'success');
                    close();
                  } catch (error) {
                    setDialogError(errorMessage(error));
                  }
                })()
              }
            >
              {t.actions.receive}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Input
            label={t.invoiceNumber}
            required
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
          />
          <Input
            label={t.invoiceDate}
            type="date"
            value={invoiceDate}
            onChange={(e) => setInvoiceDate(e.target.value)}
          />
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t.invoiceFile}
            <input
              type="file"
              accept={FILE_ACCEPT}
              onChange={(e) => setInvoiceFile(e.target.files?.[0] ?? null)}
            />
          </label>
          {dialogError && (
            <p role="alert" className="text-sm text-danger">
              {dialogError}
            </p>
          )}
        </div>
      </Modal>

      <Modal
        open={dialog === 'cancel'}
        onClose={close}
        title={t.actions.cancelTitle}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              {es.common.cancel}
            </Button>
            <Button
              variant="danger"
              loading={actions.cancel.isPending}
              onClick={() =>
                void run(
                  () => actions.cancel.mutateAsync({ id: o.id, reason }),
                  t.cancelled(number),
                )
              }
            >
              {t.actions.cancel}
            </Button>
          </>
        }
      >
        <Textarea
          label={t.actions.reason}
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
        title={t.actions.deleteTitle}
        message={t.actions.deleteMessage(number)}
        confirmLabel={t.actions.delete}
        destructive
        loading={actions.remove.isPending}
        onCancel={close}
        onConfirm={() =>
          actions.remove.mutate(o.id, {
            onSuccess: () => {
              toast.show(t.deleted(number), 'success');
              navigate(PURCHASES_PATH);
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
