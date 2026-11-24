import { useMemo, useState } from 'react';
import {
  Button,
  EditIcon,
  EmptyState,
  ErrorState,
  Card,
  Input,
  TableSkeleton,
  Pagination,
  PaperclipIcon,
  PlusIcon,
  Select,
  Table,
  TrashIcon,
  type TableColumn,
} from '@/components/ui';
import type { PartWithStats, Vehicle } from '@/domain';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { cn } from '@/lib/cn';
import { formatDate, formatUsd } from '@/lib/format';
import { usePartsByVehicle } from './api';
import { DeletePartDialog } from './DeletePartDialog';
import { PART_SORT_KEYS, PARTS_PAGE_SIZE, queryParts, type PartSortKey } from './part-query';
import { lineTotalUsd } from './part-totals';
import { PartFormModal } from './PartFormModal';
import { usePartListParams } from './usePartListParams';

const c = es.parts.columns;
const quantityFormatter = new Intl.NumberFormat('es-SV', { maximumFractionDigits: 2 });

const money = (value: number | null) => (value === null ? es.common.none : formatUsd(value));

const columns: TableColumn<PartWithStats>[] = [
  {
    key: 'name',
    header: c.name,
    sortable: true,
    primary: true,
    render: (p) => <span className="font-medium">{p.name}</span>,
  },
  {
    key: 'partNumber',
    header: c.partNumber,
    sortable: true,
    render: (p) => p.partNumber ?? es.common.none,
  },
  { key: 'purchasedFrom', header: c.purchasedFrom, sortable: true, render: (p) => p.purchasedFrom },
  {
    key: 'purchasedOn',
    header: c.purchasedOn,
    sortable: true,
    render: (p) => (
      <span className="whitespace-nowrap">
        {p.purchasedOn ? formatDate(p.purchasedOn) : es.common.none}
      </span>
    ),
  },
  {
    key: 'quantity',
    header: c.quantity,
    sortable: true,
    align: 'right',
    render: (p) => quantityFormatter.format(p.quantity),
  },
  {
    key: 'unitCost',
    header: c.unitCost,
    sortable: true,
    align: 'right',
    hideOnMobile: true,
    render: (p) => <span className="tabular-nums">{money(p.unitCostUsd)}</span>,
  },
  {
    key: 'total',
    header: c.total,
    sortable: true,
    align: 'right',
    render: (p) => <span className="font-medium tabular-nums">{money(lineTotalUsd(p))}</span>,
  },
  {
    key: 'attachments',
    header: c.attachments,
    render: (p) => (
      <span
        className={cn(
          'inline-flex items-center gap-1',
          p.attachmentCount === 0 ? 'text-muted' : 'text-primary',
        )}
        aria-label={es.parts.attachmentCount(p.attachmentCount)}
        title={es.parts.attachmentCount(p.attachmentCount)}
      >
        <PaperclipIcon size={18} />
        <span aria-hidden="true">{p.attachmentCount}</span>
      </span>
    ),
  },
];

const SORT_OPTIONS = PART_SORT_KEYS.flatMap((key) => [
  { value: key, label: es.parts.sortAsc(c[key]) },
  { value: `-${key}`, label: es.parts.sortDesc(c[key]) },
]);

type FormState = { open: false } | { open: true; part: PartWithStats | null; key: number };

/** "Repuestos" tab of the vehicle record. */
export function PartsTab({ vehicle }: { vehicle: Vehicle }) {
  const t = es.parts;
  const parts = usePartsByVehicle(vehicle.id);
  const list = usePartListParams();
  const [form, setForm] = useState<FormState>({ open: false });
  const [toDelete, setToDelete] = useState<PartWithStats | null>(null);

  const result = useMemo(
    () => (parts.data ? queryParts(parts.data, list.query) : null),
    [parts.data, list.query],
  );

  const openForm = (part: PartWithStats | null) => setForm({ open: true, part, key: Date.now() });
  const canDelete = useCan('parts.delete');
  const addButton = (
    <Button icon={<PlusIcon />} onClick={() => openForm(null)}>
      {t.add}
    </Button>
  );

  const { search, from, to } = list.query;
  const hasFilters = search !== '' || from !== null || to !== null;
  const invalidRange = from !== null && to !== null && from > to;
  const sortValue = `${list.query.direction === 'desc' ? '-' : ''}${list.query.sort}`;

  return (
    <div className="flex flex-col gap-4">
      <search className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[2_1_14rem]">
          <Input
            label={t.searchLabel}
            type="search"
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => list.setSearch(e.target.value)}
          />
        </div>
        <div className="min-w-0 flex-[1_1_9.5rem]">
          <Input
            label={t.from}
            type="date"
            value={from ?? ''}
            max={to ?? undefined}
            onChange={(e) => list.setFrom(e.target.value)}
          />
        </div>
        <div className="min-w-0 flex-[1_1_9.5rem]">
          <Input
            label={t.to}
            type="date"
            value={to ?? ''}
            min={from ?? undefined}
            onChange={(e) => list.setTo(e.target.value)}
          />
        </div>
        <div className="min-w-0 flex-[1_1_12rem] sm:hidden">
          <Select
            label={t.sortLabel}
            options={SORT_OPTIONS}
            value={sortValue}
            onChange={(e) => {
              const raw = e.target.value;
              list.setSort(
                raw.replace(/^-/, '') as PartSortKey,
                raw.startsWith('-') ? 'desc' : 'asc',
              );
            }}
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {hasFilters && (
            <Button variant="ghost" onClick={list.clearFilters}>
              {t.clearFilters}
            </Button>
          )}
          {addButton}
        </div>
      </search>
      {invalidRange && (
        <p role="alert" className="text-sm text-danger">
          {t.invalidRange}
        </p>
      )}

      {parts.isPending ? (
        <TableSkeleton rows={3} />
      ) : parts.isError || !result ? (
        <ErrorState onRetry={() => parts.refetch()} />
      ) : parts.data.length === 0 ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} action={addButton} />
      ) : result.total === 0 ? (
        <EmptyState
          title={t.noResultsTitle}
          description={t.noResultsDescription}
          action={
            <Button variant="secondary" onClick={list.clearFilters}>
              {t.clearFilters}
            </Button>
          }
        />
      ) : (
        <>
          <Card
            padded={false}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-4"
          >
            <span className="text-sm text-muted">{t.totalLabel(result.summary.count)}</span>
            <span className="flex flex-wrap items-baseline gap-x-3">
              {result.summary.unpricedCount > 0 && (
                <span className="text-xs text-muted">
                  {t.unpriced(result.summary.unpricedCount)}
                </span>
              )}
              <output
                aria-label={t.totalLabel(result.summary.count)}
                className="font-display text-2xl font-medium tabular-nums"
              >
                {formatUsd(result.summary.totalUsd)}
              </output>
            </span>
          </Card>
          <Table
            caption={t.tableCaption(vehicle.plate)}
            dense
            columns={columns}
            rows={result.rows}
            getRowKey={(p) => p.id}
            sort={{ key: list.query.sort, direction: list.query.direction }}
            onSortChange={(key) => list.toggleSort(key as PartSortKey)}
            actions={(p) => (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-touch px-0"
                  aria-label={t.edit(p.name)}
                  icon={<EditIcon size={18} />}
                  onClick={() => openForm(p)}
                />
                {canDelete && (
                  <Button
                    variant="danger-ghost"
                    size="sm"
                    className="w-touch px-0"
                    aria-label={t.remove(p.name)}
                    icon={<TrashIcon size={18} />}
                    onClick={() => setToDelete(p)}
                  />
                )}
              </>
            )}
          />
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            total={result.total}
            pageSize={PARTS_PAGE_SIZE}
            onPageChange={list.setPage}
          />
        </>
      )}

      {form.open && (
        <PartFormModal
          key={form.key}
          open
          vehicleId={vehicle.id}
          part={form.part}
          onClose={() => setForm({ open: false })}
        />
      )}
      <DeletePartDialog vehicleId={vehicle.id} part={toDelete} onClose={() => setToDelete(null)} />
    </div>
  );
}
