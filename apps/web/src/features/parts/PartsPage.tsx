import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { NEW_PART_PATH, partPath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Badge,
  Button,
  buttonClasses,
  EmptyState,
  ErrorState,
  Input,
  PlusIcon,
  Select,
  Switch,
  Table,
  TableSkeleton,
  type TableColumn,
} from '@/components/ui';
import { foldText, type Part } from '@/domain';
import { useCatalog } from '@/features/catalogs/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { useStock } from '@/features/purchases/api';
import { useParts } from './api';

/**
 * Repuestos (catalog): code, name, category, unit, minimum and state. Search, category and
 * "show inactive" and "below the minimum" live in the URL (?q=&categoria=&inactivos=1&bajo=1).
 * The stock is the inventory_stock view (never stored).
 */
export function PartsPage() {
  const t = es.parts;
  const parts = useParts();
  const categories = useCatalog('partCategories');
  const units = useCatalog('units');
  const canCreate = useCan('parts.create');
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const categoryId = params.get('categoria') ?? '';
  const showInactive = params.get('inactivos') === '1';
  const belowOnly = params.get('bajo') === '1';
  const stock = useStock();
  const stockOf = (id: string) => stock.data?.find((x) => x.partId === id);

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
    return (parts.data ?? []).filter((p) => {
      if (!showInactive && !p.isActive) return false;
      if (categoryId && p.categoryId !== categoryId) return false;
      if (belowOnly && !stockOf(p.id)?.belowMin) return false;
      const haystack = foldText(`${p.internalCode} ${p.name}`);
      return terms.every((term) => haystack.includes(term));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stockOf reads stock.data
  }, [parts.data, stock.data, search, categoryId, showInactive, belowOnly]);

  const categoryName = (id: string) => categories.data?.find((c) => c.id === id)?.name ?? '';
  const unitName = (id: string) => units.data?.find((u) => u.id === id)?.code ?? '';

  const columns: TableColumn<Part>[] = [
    {
      key: 'code',
      header: t.columns.code,
      primary: true,
      render: (p) => (
        <Link
          to={partPath(p.id)}
          className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline sm:min-h-0"
        >
          {p.internalCode}
        </Link>
      ),
    },
    { key: 'name', header: t.columns.name, render: (p) => p.name },
    { key: 'category', header: t.columns.category, render: (p) => categoryName(p.categoryId) },
    { key: 'unit', header: t.columns.unit, hideOnMobile: true, render: (p) => unitName(p.unitId) },
    {
      key: 'stock',
      header: t.columns.stock,
      align: 'right',
      render: (p) => stockOf(p.id)?.stock ?? 0,
    },
    { key: 'min', header: t.columns.minStock, hideOnMobile: true, render: (p) => p.minStock },
    {
      key: 'status',
      header: t.columns.status,
      render: (p) =>
        stockOf(p.id)?.belowMin && p.isActive ? (
          <Badge tone="danger">{t.belowMin}</Badge>
        ) : p.isActive ? (
          <Badge tone="primary">{t.active}</Badge>
        ) : (
          <Badge tone="neutral">{t.inactive}</Badge>
        ),
    },
  ];

  const newButton = canCreate ? (
    <Link to={NEW_PART_PATH} className={buttonClasses('primary')}>
      <PlusIcon />
      {t.newPart}
    </Link>
  ) : undefined;

  const pending = parts.isPending || categories.isPending || units.isPending;
  const failed = parts.isError || categories.isError || units.isError;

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
        <div className="min-w-0 flex-[1_1_11rem]">
          <Select
            label={t.categoryFilter}
            placeholder={t.allCategories}
            options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
            value={categoryId}
            onChange={(e) => setParam('categoria', e.target.value)}
          />
        </div>
        <Switch
          label={t.belowMinFilter}
          checked={belowOnly}
          onChange={(checked) => setParam('bajo', checked ? '1' : '')}
          className="min-h-control"
        />
        <Switch
          label={t.inactiveFilter}
          checked={showInactive}
          onChange={(checked) => setParam('inactivos', checked ? '1' : '')}
          className="min-h-control"
        />
      </search>

      {pending ? (
        <TableSkeleton />
      ) : failed ? (
        <ErrorState onRetry={() => void parts.refetch()} />
      ) : parts.data.length === 0 ? (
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
        <Table caption={t.tableCaption} columns={columns} rows={rows} getRowKey={(p) => p.id} />
      )}
    </>
  );
}
