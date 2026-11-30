import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { partPath } from '@/app/paths';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FilterChip,
  Input,
  PlusIcon,
  Table,
  TableSkeleton,
  TrashIcon,
  useToast,
  type BadgeTone,
  type TableColumn,
} from '@/components/ui';
import { foldText, type CompatiblePart, type StockState, type Vehicle } from '@/domain';
import { useCatalog } from '@/features/catalogs/api';
import { useAllVehicles } from '@/features/vehicles/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { formatUsd } from '@/lib/format';
import { AddCompatiblePartsModal } from './AddCompatiblePartsModal';
import { useAllPartCompatibility, useCompatibleParts, useRemoveCompatibility } from './api';

/** ?mostrar= values; "todos" is the default and is not written. */
type StockFilter = 'todos' | 'bajo' | 'existencia';
const FILTERS: StockFilter[] = ['todos', 'bajo', 'existencia'];

const STATE_TONES: Record<StockState, BadgeTone> = {
  ok: 'primary',
  low: 'danger-outline',
  out: 'danger',
};

function matchesFilter(row: CompatiblePart, filter: StockFilter): boolean {
  if (filter === 'bajo') return row.belowMin;
  if (filter === 'existencia') return row.stock > 0;
  return true;
}

/**
 * Ficha → Compatibles (VEH-11): parts whose part_compatibility row covers the vehicle's model
 * and year, with stock, minimum, state and the lowest list price. Search and filter live in the
 * URL (?buscar=, ?mostrar=). Adding is parts.edit; removing (for the whole model) parts.delete.
 */
export function CompatiblePartsTab({ vehicle }: { vehicle: Vehicle }) {
  const t = es.compatibleParts;
  const compatible = useCompatibleParts(vehicle.id);
  const vehicles = useAllVehicles();
  const categories = useCatalog('partCategories');
  const modelRows = useAllPartCompatibility();
  const remove = useRemoveCompatibility();
  const canAdd = useCan('parts.edit');
  const canRemove = useCan('parts.delete');
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<CompatiblePart | null>(null);
  const [params, setParams] = useSearchParams();
  const search = params.get('buscar') ?? '';
  const rawFilter = params.get('mostrar') ?? '';
  const filter: StockFilter = (FILTERS as string[]).includes(rawFilter)
    ? (rawFilter as StockFilter)
    : 'todos';
  const setParam = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value && value !== 'todos') next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const modelName = `${vehicle.brand} ${vehicle.model}`;
  const modelVehicles = vehicles.data
    ? vehicles.data.filter((v) => v.modelId === vehicle.modelId).length
    : null;
  const all = useMemo(() => compatible.data ?? [], [compatible.data]);
  const searched = useMemo(() => {
    const terms = foldText(search).split(/\s+/).filter(Boolean);
    return all.filter((r) =>
      terms.every((term) => foldText(`${r.part.internalCode} ${r.part.name}`).includes(term)),
    );
  }, [all, search]);
  const rows = searched.filter((r) => matchesFilter(r, filter));
  // Every part already linked to the model (also with years that do not cover this vehicle).
  const excluded = useMemo(
    () =>
      new Set([
        ...all.map((r) => r.part.id),
        ...(modelRows.data ?? [])
          .filter((c) => c.vehicleModelId === vehicle.modelId)
          .map((c) => c.partId),
      ]),
    [all, modelRows.data, vehicle.modelId],
  );

  const categoryOf = (id: string) => categories.data?.find((c) => c.id === id)?.name ?? '';
  const columns: TableColumn<CompatiblePart>[] = [
    {
      key: 'code',
      header: t.columns.code,
      primary: true,
      render: (r) => (
        <Link
          to={partPath(r.part.id)}
          className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline sm:min-h-0"
        >
          {r.part.internalCode}
        </Link>
      ),
    },
    {
      key: 'name',
      header: t.columns.name,
      render: (r) => (
        <>
          {r.part.name}
          {(r.yearFrom !== null || r.yearTo !== null) && (
            <span className="block text-xs text-muted">{t.years(r.yearFrom, r.yearTo)}</span>
          )}
        </>
      ),
    },
    {
      key: 'category',
      header: t.columns.category,
      hideOnMobile: true,
      hideOnTablet: true,
      render: (r) => categoryOf(r.part.categoryId),
    },
    { key: 'stock', header: t.columns.stock, align: 'right', render: (r) => r.stock },
    { key: 'min', header: t.columns.min, align: 'right', render: (r) => r.minStock },
    {
      key: 'status',
      header: t.columns.status,
      render: (r) => <Badge tone={STATE_TONES[r.state]}>{t.states[r.state]}</Badge>,
    },
    {
      key: 'price',
      header: t.columns.price,
      align: 'right',
      hideOnMobile: true,
      render: (r) =>
        r.lowestListPrice === null ? (
          <span className="text-muted">{t.noPrice}</span>
        ) : (
          formatUsd(r.lowestListPrice)
        ),
    },
  ];

  const addButton = canAdd ? (
    <Button icon={<PlusIcon />} onClick={() => setAdding(true)}>
      {t.add}
    </Button>
  ) : null;

  const counts: Record<StockFilter, number> = {
    todos: searched.length,
    bajo: searched.filter((r) => r.belowMin).length,
    existencia: searched.filter((r) => r.stock > 0).length,
  };

  const body = compatible.isPending ? (
    <TableSkeleton />
  ) : compatible.isError ? (
    <ErrorState onRetry={() => void compatible.refetch()} />
  ) : all.length === 0 ? (
    <EmptyState
      title={t.emptyTitle(`${modelName} ${vehicle.year}`)}
      description={canAdd ? t.emptyDescription : t.emptyReadOnly}
      action={addButton ?? undefined}
    />
  ) : (
    <>
      <search className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[2_1_16rem]">
          <Input
            label={t.searchLabel}
            type="search"
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => setParam('buscar', e.target.value)}
          />
        </div>
        <div role="group" aria-label={t.filterLabel} className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <FilterChip
              key={f}
              label={t.filters[f === 'todos' ? 'all' : f === 'bajo' ? 'below' : 'inStock']}
              count={counts[f]}
              pressed={filter === f}
              onClick={() => setParam('mostrar', f)}
            />
          ))}
        </div>
      </search>
      {rows.length === 0 ? (
        <EmptyState title={t.noResultsTitle} description={t.noResultsDescription} />
      ) : (
        <Table
          caption={t.tableCaption(modelName)}
          columns={columns}
          rows={rows}
          getRowKey={(r) => r.part.id}
          actions={
            canRemove
              ? (r) => (
                  <Button
                    variant="danger-ghost"
                    size="sm"
                    icon={<TrashIcon />}
                    aria-label={t.removeFor(r.part.name)}
                    onClick={() => setRemoving(r)}
                  >
                    {t.remove}
                  </Button>
                )
              : undefined
          }
        />
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-[1_1_18rem] text-sm text-muted">
          {modelVehicles === null ? ' ' : t.modelNote(modelVehicles, modelName)}
        </p>
        {all.length > 0 && addButton}
      </div>
      {body}
      <AddCompatiblePartsModal
        open={adding}
        onClose={() => setAdding(false)}
        vehicleModelId={vehicle.modelId}
        modelName={modelName}
        vehicleYear={vehicle.year}
        excludedPartIds={excluded}
      />
      <ConfirmDialog
        open={removing !== null}
        title={removing ? t.removeTitle(removing.part.name) : ''}
        message={removing ? t.removeMessage(modelName, modelVehicles ?? 0) : ''}
        confirmLabel={t.remove}
        destructive
        loading={remove.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          remove.mutate(
            { partId: removing.part.id, vehicleModelId: vehicle.modelId },
            {
              onSuccess: () => {
                toast.show(t.removed, 'success');
                setRemoving(null);
              },
              onError: (error) => toast.show(errorMessage(error), 'error'),
            },
          );
        }}
      />
    </div>
  );
}
