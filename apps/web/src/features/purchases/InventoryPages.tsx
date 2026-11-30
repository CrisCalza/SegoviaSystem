import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  INVENTORY_PATH,
  inventoryPartPath,
  NEW_PURCHASE_PATH,
  partPath,
  purchasePath,
} from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Badge,
  Breadcrumbs,
  Button,
  buttonClasses,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Switch,
  Table,
  TableSkeleton,
  Textarea,
  useToast,
  type TableColumn,
} from '@/components/ui';
import {
  foldText,
  formatPurchaseNumber,
  partsBelowMinimum,
  suggestedOrderQuantity,
  MOVEMENT_KIND_LABELS,
  type InventoryMovement,
  type Part,
} from '@/domain';
import { useCatalog } from '@/features/catalogs/api';
import { useParts } from '@/features/parts/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { formatDate } from '@/lib/format';
import {
  useMovements,
  usePurchaseActions,
  usePurchaseItems,
  usePurchaseOrders,
  useStock,
} from './api';

interface StockRow extends Part {
  stock: number;
  belowMin: boolean;
}

/** /inventario: stock (sum of the movements), minimum and state; "below the minimum" filter. */
export function InventoryPage() {
  const t = es.inventory;
  const parts = useParts();
  const stock = useStock();
  const categories = useCatalog('partCategories');
  const units = useCatalog('units');
  const canBuy = useCan('purchases.create');
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const belowOnly = params.get('bajo') === '1';
  const setParam = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const rows: StockRow[] = useMemo(() => {
    const terms = foldText(search).split(/\s+/).filter(Boolean);
    const allParts = parts.data ?? [];
    const allStock = stock.data ?? [];
    // The same function as the dashboard figure "Repuestos bajo el mínimo".
    const below = new Set(partsBelowMinimum(allParts, allStock).map((p) => p.id));
    return allParts
      .filter((p) => p.isActive)
      .map((p) => {
        const s = allStock.find((x) => x.partId === p.id);
        return { ...p, stock: s?.stock ?? 0, belowMin: below.has(p.id) };
      })
      .filter((p) => !belowOnly || p.belowMin)
      .filter((p) => terms.every((term) => foldText(`${p.internalCode} ${p.name}`).includes(term)));
  }, [parts.data, stock.data, search, belowOnly]);

  const columns: TableColumn<StockRow>[] = [
    {
      key: 'code',
      header: t.columns.code,
      primary: true,
      render: (p) => (
        <Link
          to={inventoryPartPath(p.id)}
          className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline sm:min-h-0"
        >
          {p.internalCode}
        </Link>
      ),
    },
    { key: 'name', header: t.columns.name, render: (p) => p.name },
    {
      key: 'category',
      header: t.columns.category,
      hideOnMobile: true,
      render: (p) => categories.data?.find((c) => c.id === p.categoryId)?.name ?? '',
    },
    {
      key: 'unit',
      header: t.columns.unit,
      hideOnMobile: true,
      render: (p) => units.data?.find((u) => u.id === p.unitId)?.code ?? '',
    },
    { key: 'stock', header: t.columns.stock, align: 'right', render: (p) => p.stock },
    { key: 'min', header: t.columns.min, align: 'right', render: (p) => p.minStock },
    {
      key: 'suggested',
      header: t.columns.suggested,
      align: 'right',
      render: (p) => (p.belowMin ? suggestedOrderQuantity(p.stock, p.minStock) : '—'),
    },
    {
      key: 'status',
      header: t.columns.status,
      render: (p) =>
        p.belowMin ? (
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge tone="danger">{t.belowMin}</Badge>
            {canBuy && (
              <Link
                to={`${NEW_PURCHASE_PATH}?repuesto=${p.id}&cantidad=${suggestedOrderQuantity(p.stock, p.minStock)}`}
                className="text-sm text-primary underline underline-offset-4"
                aria-label={t.createOrderFor(p.name)}
              >
                {t.createOrder}
              </Link>
            )}
          </span>
        ) : (
          <Badge tone="primary">{t.ok}</Badge>
        ),
    },
  ];

  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <search className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[2_1_16rem]">
          <Input
            label={t.searchLabel}
            type="search"
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => setParam('q', e.target.value)}
          />
        </div>
        <Switch
          label={t.belowMinFilter}
          checked={belowOnly}
          onChange={(checked) => setParam('bajo', checked ? '1' : '')}
          className="min-h-control"
        />
      </search>
      {parts.isPending || stock.isPending ? (
        <TableSkeleton />
      ) : parts.isError || stock.isError ? (
        <ErrorState onRetry={() => void stock.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={t.noResultsTitle} description={t.noResultsDescription} />
      ) : (
        <Table caption={t.tableCaption} columns={columns} rows={rows} getRowKey={(p) => p.id} />
      )}
    </>
  );
}

/** /inventario/:partId: the ledger of a part, with links to its documents, and Ajustar. */
export function InventoryPartPage() {
  const t = es.inventory;
  const { partId = '' } = useParams();
  const parts = useParts();
  const movements = useMovements(partId);
  const stock = useStock();
  const orders = usePurchaseOrders();
  const items = usePurchaseItems();
  const actions = usePurchaseActions();
  const canAdjust = useCan('inventory.adjust');
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const part = parts.data?.find((p) => p.id === partId);

  if (parts.isPending || movements.isPending) return <TableSkeleton />;
  if (!part) return <EmptyState title={t.notFoundTitle} />;
  const current = stock.data?.find((s) => s.partId === partId)?.stock ?? 0;

  const documentOf = (m: InventoryMovement) => {
    if (!m.purchaseOrderItemId) return null;
    const item = items.data?.find((i) => i.id === m.purchaseOrderItemId);
    const order = orders.data?.find((o) => o.id === item?.purchaseOrderId);
    return order ? (
      <Link to={purchasePath(order.id)} className="text-primary underline underline-offset-4">
        {formatPurchaseNumber(order.number)}
      </Link>
    ) : null;
  };

  const columns: TableColumn<InventoryMovement>[] = [
    { key: 'date', header: t.date, primary: true, render: (m) => formatDate(m.movedOn) },
    { key: 'kind', header: t.kind, render: (m) => MOVEMENT_KIND_LABELS[m.kind] },
    {
      key: 'qty',
      header: t.quantity,
      align: 'right',
      render: (m) => (m.quantityDelta > 0 ? `+${m.quantityDelta}` : String(m.quantityDelta)),
    },
    { key: 'doc', header: t.document, render: (m) => documentOf(m) ?? '—' },
    { key: 'reason', header: t.reason, hideOnMobile: true, render: (m) => m.reason ?? '—' },
  ];

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: INVENTORY_PATH }, { label: part.internalCode }]}
      />
      <PageHeader
        title={part.name}
        description={t.stockNow(String(current))}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to={partPath(part.id)} className={buttonClasses('secondary')}>
              {es.parts.title}
            </Link>
            {canAdjust && <Button onClick={() => setOpen(true)}>{t.adjust}</Button>}
          </div>
        }
      />
      <Card>
        <h2 className="mb-4 font-display text-section">{t.ledgerTitle}</h2>
        {(movements.data ?? []).length === 0 ? (
          <p className="text-muted">{t.ledgerEmpty}</p>
        ) : (
          <Table
            caption={t.ledgerCaption}
            columns={columns}
            rows={movements.data ?? []}
            getRowKey={(m) => m.id}
          />
        )}
      </Card>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t.adjustTitle}
        description={t.adjustHint}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {es.common.cancel}
            </Button>
            <Button
              loading={actions.adjust.isPending}
              onClick={() =>
                actions.adjust.mutate(
                  { partId, delta: Number(delta.replace(',', '.')), reason },
                  {
                    onSuccess: () => {
                      toast.show(t.adjusted, 'success');
                      setOpen(false);
                      setDelta('');
                      setReason('');
                      setError('');
                    },
                    onError: (e) => setError(errorMessage(e)),
                  },
                )
              }
            >
              {t.adjust}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Input
            label={t.delta}
            inputMode="decimal"
            required
            value={delta}
            onChange={(e) => setDelta(e.target.value)}
          />
          <Textarea
            label={t.reason}
            required
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
        </div>
      </Modal>
    </>
  );
}
