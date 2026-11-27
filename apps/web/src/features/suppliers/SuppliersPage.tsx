import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { NEW_SUPPLIER_PATH, supplierPath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Badge,
  Button,
  buttonClasses,
  EmptyState,
  ErrorState,
  Input,
  PlusIcon,
  Switch,
  Table,
  TableSkeleton,
  type TableColumn,
} from '@/components/ui';
import { foldText, type Supplier } from '@/domain';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { useSupplierBranches, useSuppliers } from './api';

/** Proveedores: name, NIT, phone, branches and state. Search and "inactive" in the URL. */
export function SuppliersPage() {
  const t = es.suppliers;
  const suppliers = useSuppliers();
  const branches = useSupplierBranches();
  const canManage = useCan('suppliers.manage');
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const showInactive = params.get('inactivos') === '1';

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

  const rows = useMemo(() => {
    const terms = foldText(search).split(/\s+/).filter(Boolean);
    return (suppliers.data ?? []).filter((s) => {
      if (!showInactive && !s.isActive) return false;
      const haystack = foldText(`${s.name} ${s.taxId ?? ''} ${s.phone ?? ''}`);
      return terms.every((term) => haystack.includes(term));
    });
  }, [suppliers.data, search, showInactive]);

  const branchCount = (id: string) =>
    (branches.data ?? []).filter((b) => b.supplierId === id && b.isActive).length;

  const columns: TableColumn<Supplier>[] = [
    {
      key: 'name',
      header: t.columns.name,
      primary: true,
      render: (s) => (
        <Link
          to={supplierPath(s.id)}
          className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline sm:min-h-0"
        >
          {s.name}
        </Link>
      ),
    },
    { key: 'taxId', header: t.columns.taxId, hideOnMobile: true, render: (s) => s.taxId ?? '—' },
    { key: 'phone', header: t.columns.phone, render: (s) => s.phone ?? '—' },
    {
      key: 'branches',
      header: t.columns.branches,
      hideOnMobile: true,
      render: (s) => t.branchCount(branchCount(s.id)),
    },
    {
      key: 'status',
      header: t.columns.status,
      render: (s) =>
        s.isActive ? (
          <Badge tone="primary">{t.active}</Badge>
        ) : (
          <Badge tone="neutral">{t.inactive}</Badge>
        ),
    },
  ];

  const newButton = canManage ? (
    <Link to={NEW_SUPPLIER_PATH} className={buttonClasses('primary')}>
      <PlusIcon />
      {t.newSupplier}
    </Link>
  ) : undefined;

  return (
    <>
      <PageHeader title={t.title} description={t.description} actions={newButton} />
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
          label={t.inactiveFilter}
          checked={showInactive}
          onChange={(checked) => setParam('inactivos', checked ? '1' : '')}
          className="min-h-control"
        />
      </search>
      {suppliers.isPending || branches.isPending ? (
        <TableSkeleton />
      ) : suppliers.isError || branches.isError ? (
        <ErrorState onRetry={() => void suppliers.refetch()} />
      ) : suppliers.data.length === 0 ? (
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
        <Table caption={t.tableCaption} columns={columns} rows={rows} getRowKey={(s) => s.id} />
      )}
    </>
  );
}
