import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { NEW_PURCHASE_PATH, purchasePath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Button,
  buttonClasses,
  EmptyState,
  ErrorState,
  Input,
  PlusIcon,
  Select,
  Table,
  TableSkeleton,
  type TableColumn,
} from '@/components/ui';
import {
  formatPurchaseNumber,
  PURCHASE_ORDER_STATUSES,
  PURCHASE_ORDER_STATUS_LABELS,
  type PurchaseOrder,
} from '@/domain';
import { useEmployees } from '@/features/employees/api';
import { useSuppliers } from '@/features/suppliers/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { formatDate, formatUsd } from '@/lib/format';
import { usePurchaseOrders, usePurchaseTotals } from './api';
import { PurchaseStatusBadge } from './PurchaseStatusBadge';

/** Compras: number, supplier, buyer, state, date and computed total; filters in the URL. */
export function PurchasesPage() {
  const t = es.purchases;
  const orders = usePurchaseOrders();
  const totals = usePurchaseTotals();
  const suppliers = useSuppliers();
  const employees = useEmployees();
  const canCreate = useCan('purchases.create');
  const [params, setParams] = useSearchParams();
  const status = params.get('estado') ?? '';
  const supplierId = params.get('proveedor') ?? '';
  const from = params.get('desde') ?? '';
  const to = params.get('hasta') ?? '';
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

  const dateOf = (o: PurchaseOrder) => o.receivedOn ?? o.orderedOn ?? o.createdAt.slice(0, 10);
  const rows = useMemo(
    () =>
      (orders.data ?? []).filter(
        (o) =>
          (!status || o.status === status) &&
          (!supplierId || o.supplierId === supplierId) &&
          (!from || dateOf(o) >= from) &&
          (!to || dateOf(o) <= to),
      ),
    [orders.data, status, supplierId, from, to],
  );
  const supplierName = (id: string) => suppliers.data?.find((s) => s.id === id)?.name ?? '';
  const buyerName = (id: string) => employees.data?.find((e) => e.id === id)?.fullName ?? '';
  const totalOf = (id: string) => totals.data?.find((x) => x.purchaseOrderId === id)?.total ?? 0;

  const columns: TableColumn<PurchaseOrder>[] = [
    {
      key: 'number',
      header: t.columns.number,
      primary: true,
      render: (o) => (
        <Link
          to={purchasePath(o.id)}
          className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline sm:min-h-0"
        >
          {formatPurchaseNumber(o.number)}
        </Link>
      ),
    },
    { key: 'supplier', header: t.columns.supplier, render: (o) => supplierName(o.supplierId) },
    {
      key: 'buyer',
      header: t.columns.buyer,
      hideOnMobile: true,
      render: (o) => buyerName(o.buyerId),
    },
    {
      key: 'status',
      header: t.columns.status,
      render: (o) => <PurchaseStatusBadge status={o.status} />,
    },
    {
      key: 'date',
      header: t.columns.date,
      hideOnMobile: true,
      render: (o) => formatDate(dateOf(o)),
    },
    {
      key: 'total',
      header: t.columns.total,
      align: 'right',
      render: (o) => formatUsd(totalOf(o.id)),
    },
  ];

  const newButton = canCreate ? (
    <Link to={NEW_PURCHASE_PATH} className={buttonClasses('primary')}>
      <PlusIcon />
      {t.newOrder}
    </Link>
  ) : undefined;
  const pending =
    orders.isPending || totals.isPending || suppliers.isPending || employees.isPending;

  return (
    <>
      <PageHeader title={t.title} description={t.description} actions={newButton} />
      <search className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[1_1_10rem]">
          <Select
            label={t.statusFilter}
            placeholder={t.allStatuses}
            options={PURCHASE_ORDER_STATUSES.map((s) => ({
              value: s,
              label: PURCHASE_ORDER_STATUS_LABELS[s],
            }))}
            value={status}
            onChange={(e) => setParam('estado', e.target.value)}
          />
        </div>
        <div className="min-w-0 flex-[2_1_14rem]">
          <Select
            label={t.supplierFilter}
            placeholder={t.allSuppliers}
            options={(suppliers.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
            value={supplierId}
            onChange={(e) => setParam('proveedor', e.target.value)}
          />
        </div>
        <div className="min-w-0 flex-[1_1_9rem]">
          <Input
            label={t.from}
            type="date"
            value={from}
            onChange={(e) => setParam('desde', e.target.value)}
          />
        </div>
        <div className="min-w-0 flex-[1_1_9rem]">
          <Input
            label={t.to}
            type="date"
            value={to}
            onChange={(e) => setParam('hasta', e.target.value)}
          />
        </div>
      </search>
      {pending ? (
        <TableSkeleton />
      ) : orders.isError ? (
        <ErrorState onRetry={() => void orders.refetch()} />
      ) : orders.data.length === 0 ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} action={newButton} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={t.noResultsTitle}
          description={t.noResultsDescription}
          action={
            <Button variant="secondary" onClick={() => setParams({}, { replace: true })}>
              {es.vehicles.clearFilters}
            </Button>
          }
        />
      ) : (
        <Table caption={t.tableCaption} columns={columns} rows={rows} getRowKey={(o) => o.id} />
      )}
    </>
  );
}
