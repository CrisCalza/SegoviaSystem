import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { FLEETS_PATH, fleetVehiclesPath, vehiclePath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Breadcrumbs,
  Button,
  EmptyState,
  ErrorState,
  FilterChip,
  Input,
  TableSkeleton,
  useFirstAppearance,
  Pagination,
  PlateTag,
  PlusIcon,
  Select,
  Table,
  VehicleStatusBadge,
  type TableColumn,
} from '@/components/ui';
import { VEHICLE_STATUSES, VEHICLE_TYPE_LABELS, type Vehicle } from '@/domain';
import { useVehicleModels } from '@/features/catalogs/api';
import { useFleetsWithStats } from '@/features/fleets/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { useScheduledMaintenances } from '@/features/maintenances/api';
import { getMaintenanceState } from '@/features/maintenances/dates';
import { nextMaintenanceByVehicle } from '@/features/maintenances/maintenance-alerts';
import { MaintenanceStatusBadge } from '@/features/maintenances/MaintenanceStatusBadge';
import { todayIso } from '@/lib/calendar';
import { formatDate } from '@/lib/format';
import { useVehiclesByFleet } from './api';
import { NewVehicleModal } from './NewVehicleModal';
import { TransferVehiclesModal } from './TransferVehiclesModal';
import { useVehicleListParams } from './useVehicleListParams';
import { VehicleThumbnail } from './VehicleThumbnail';
import {
  countVehicleFilters,
  PAGE_SIZE,
  queryVehicles,
  VEHICLE_SORT_KEYS,
  type VehicleMaintenanceContext,
  type VehicleSortKey,
} from './vehicle-query';

const c = es.vehicles.columns;

interface Selection {
  selected: ReadonlySet<string>;
  toggle: (id: string) => void;
}

function buildColumns(
  ctx: VehicleMaintenanceContext,
  selection: Selection | null,
): TableColumn<Vehicle>[] {
  const selectColumn: TableColumn<Vehicle>[] = selection
    ? [
        {
          key: 'select',
          header: es.transfer.selectHeader,
          render: (v) => (
            // The label is the 44 px touch target around a real checkbox.
            <label className="inline-flex size-touch cursor-pointer items-center justify-center">
              <input
                type="checkbox"
                className="h-touch w-5 cursor-pointer accent-primary"
                aria-label={es.transfer.selectLabel(v.internalCode)}
                checked={selection.selected.has(v.id)}
                onChange={() => selection.toggle(v.id)}
              />
            </label>
          ),
        },
      ]
    : [];
  return [
    ...selectColumn,
    {
      key: 'internalCode',
      header: c.internalCode,
      sortable: true,
      primary: true,
      // Thumbnail, code (the link) and brand + model together, as in the v2 design.
      render: (v) => (
        <span className="inline-flex items-center gap-3">
          <VehicleThumbnail vehicle={v} />
          <span className="flex min-w-0 flex-col">
            <Link
              to={vehiclePath(v.id)}
              className="inline-flex min-h-touch items-center self-start font-semibold whitespace-nowrap text-primary underline-offset-4 hover:underline sm:min-h-0"
            >
              {v.internalCode}
            </Link>
            <span className="text-sm font-normal text-muted">
              {v.brand} {v.model}
            </span>
          </span>
        </span>
      ),
    },
    {
      key: 'plate',
      header: c.plate,
      sortable: true,
      render: (v) => <PlateTag plate={v.plate} />,
    },
    { key: 'year', header: c.year, sortable: true, align: 'right', render: (v) => v.year },
    {
      key: 'type',
      header: c.type,
      sortable: true,
      hideOnMobile: true,
      hideOnTablet: true,
      render: (v) => VEHICLE_TYPE_LABELS[v.type],
    },
    {
      key: 'status',
      header: c.status,
      sortable: true,
      render: (v) => <VehicleStatusBadge status={v.status} />,
    },
    {
      key: 'nextMaintenance',
      header: c.nextMaintenance,
      sortable: true,
      render: (v) => {
        const next = ctx.nextByVehicle.get(v.id);
        if (!next) return <span className="text-muted">{es.vehicles.noMaintenance}</span>;
        return (
          <span className="inline-flex flex-wrap items-center justify-end gap-2 sm:justify-start lg:flex-nowrap">
            <span className="whitespace-nowrap">{formatDate(next.scheduledOn)}</span>
            <MaintenanceStatusBadge state={getMaintenanceState(next, ctx.today)} />
          </span>
        );
      },
    },
  ];
}

const SORT_OPTIONS = VEHICLE_SORT_KEYS.flatMap((key) => [
  { value: key, label: es.vehicles.sortAsc(c[key]) },
  { value: `-${key}`, label: es.vehicles.sortDesc(c[key]) },
]);

export function VehiclesPage() {
  const t = es.vehicles;
  const { fleetId = '' } = useParams();
  const navigate = useNavigate();
  const fleets = useFleetsWithStats();
  const vehicles = useVehiclesByFleet(fleetId);
  const scheduled = useScheduledMaintenances();
  const list = useVehicleListParams();
  const [creating, setCreating] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const models = useVehicleModels();
  const canMove = useCan('vehicles.edit');
  const today = todayIso();

  const context = useMemo<VehicleMaintenanceContext>(
    () => ({ nextByVehicle: nextMaintenanceByVehicle(scheduled.data ?? []), today }),
    [scheduled.data, today],
  );
  const columns = useMemo(
    () =>
      buildColumns(
        context,
        canMove
          ? {
              selected,
              toggle: (id) =>
                setSelected((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                }),
            }
          : null,
      ),
    [context, canMove, selected],
  );
  // Only vehicles still in this fleet count (a move or a delete drops them).
  const selectedIds = (vehicles.data ?? []).filter((v) => selected.has(v.id)).map((v) => v.id);
  const fleetModels = useMemo(() => {
    const used = new Set((vehicles.data ?? []).map((v) => v.modelId));
    return (models.data ?? []).filter((m) => used.has(m.id));
  }, [models.data, vehicles.data]);
  const result = useMemo(
    () =>
      vehicles.data && scheduled.data ? queryVehicles(vehicles.data, list.query, context) : null,
    [vehicles.data, scheduled.data, list.query, context],
  );
  const counts = useMemo(
    () => (vehicles.data && scheduled.data ? countVehicleFilters(vehicles.data, context) : null),
    [vehicles.data, scheduled.data, context],
  );

  const canCreate = useCan('vehicles.create');
  // Rows rise in staggered only when the list first appears on this visit, not on every filter.
  const enteringRows = useFirstAppearance(Boolean(result && result.rows.length > 0));

  if (fleets.isPending) return <TableSkeleton />;
  if (fleets.isError) return <ErrorState onRetry={() => fleets.refetch()} />;

  const fleet = fleets.data.find((f) => f.id === fleetId);
  if (!fleet) {
    return (
      <EmptyState
        title={es.fleets.notFoundTitle}
        description={es.fleets.notFoundDescription}
        action={
          <Link to={FLEETS_PATH} className="text-primary underline underline-offset-4">
            {es.fleets.backToFleets}
          </Link>
        }
      />
    );
  }

  const hasFilters =
    list.query.search !== '' ||
    list.query.status !== null ||
    Boolean(list.query.modelId) ||
    list.query.overdueOnly;
  const sortValue = `${list.query.direction === 'desc' ? '-' : ''}${list.query.sort}`;

  return (
    <>
      <Breadcrumbs
        label={t.breadcrumbLabel}
        items={[{ label: es.fleets.title, to: FLEETS_PATH }, { label: fleet.name }]}
      />
      <PageHeader
        title={fleet.name}
        description={`${fleet.ownerName} · ${es.fleets.vehicleCount(fleet.vehicleCount)}`}
        actions={
          <>
            <div className="w-full min-w-48 sm:w-56">
              <Select
                label={t.changeFleet}
                value={fleet.id}
                options={fleets.data.map((f) => ({ value: f.id, label: f.name }))}
                onChange={(e) => navigate(fleetVehiclesPath(e.target.value))}
              />
            </div>
            {canCreate && (
              <div className="flex items-end">
                <Button icon={<PlusIcon />} onClick={() => setCreating(true)}>
                  {t.newVehicle}
                </Button>
              </div>
            )}
          </>
        }
      />

      <search className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[2_1_16rem]">
          <Input
            label={t.searchLabel}
            type="search"
            placeholder={t.searchPlaceholder}
            value={list.query.search}
            onChange={(e) => list.setSearch(e.target.value)}
          />
        </div>
        <div className="min-w-0 flex-[1_1_11rem]">
          <Select
            label={t.modelFilter}
            placeholder={t.allModels}
            options={fleetModels.map((m) => ({ value: m.id, label: `${m.brand} ${m.model}` }))}
            value={list.query.modelId ?? ''}
            onChange={(e) => list.setModel(e.target.value || null)}
          />
        </div>
        {/* Mobile has no table headers: sorting gets its own control. */}
        <div className="min-w-0 flex-[1_1_11rem] sm:hidden">
          <Select
            label={es.vehicles.sortLabel}
            options={SORT_OPTIONS}
            value={sortValue}
            onChange={(e) => {
              const raw = e.target.value;
              list.setSort(
                raw.replace(/^-/, '') as VehicleSortKey,
                raw.startsWith('-') ? 'desc' : 'asc',
              );
            }}
          />
        </div>
        {hasFilters && (
          <Button variant="ghost" onClick={list.clearFilters}>
            {t.clearFilters}
          </Button>
        )}
        {/* Status chips pick one; "Con mantenimiento vencido" is an extra toggle (red border). */}
        <div role="group" aria-label={t.filtersLabel} className="flex w-full flex-wrap gap-2">
          <FilterChip
            label={t.chipAll}
            count={counts?.all}
            pressed={list.query.status === null}
            onClick={() => list.setStatus(null)}
          />
          {VEHICLE_STATUSES.map((status) => (
            <FilterChip
              key={status}
              label={t.chipStatus[status]}
              count={counts?.byStatus[status]}
              pressed={list.query.status === status}
              onClick={() => list.setStatus(list.query.status === status ? null : status)}
            />
          ))}
          <FilterChip
            label={t.overdueFilter}
            count={counts?.overdue}
            tone="danger"
            pressed={list.query.overdueOnly}
            onClick={() => list.setOverdueOnly(!list.query.overdueOnly)}
          />
        </div>
      </search>

      {vehicles.isPending || scheduled.isPending ? (
        <TableSkeleton />
      ) : vehicles.isError || scheduled.isError || !result ? (
        <ErrorState
          onRetry={() => {
            void vehicles.refetch();
            void scheduled.refetch();
          }}
        />
      ) : vehicles.data.length === 0 ? (
        <EmptyState
          title={t.emptyFleetTitle}
          description={t.emptyFleetDescription}
          action={
            canCreate ? (
              <Button icon={<PlusIcon />} onClick={() => setCreating(true)}>
                {t.newVehicle}
              </Button>
            ) : undefined
          }
        />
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
          {canMove && selectedIds.length > 0 && (
            <div
              role="region"
              aria-label={es.transfer.selectionLabel}
              className="mb-3 flex flex-wrap items-center gap-3 rounded-card border border-border bg-primary-tint px-4 py-2"
            >
              <span className="font-medium" aria-live="polite">
                {es.transfer.selected(selectedIds.length)}
              </span>
              <Button size="sm" onClick={() => setTransferring(true)}>
                {es.transfer.action}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                {es.transfer.clear}
              </Button>
            </div>
          )}
          <Table
            caption={t.tableCaption(fleet.name)}
            columns={columns}
            rows={result.rows}
            getRowKey={(v) => v.id}
            dense
            animateRows={enteringRows}
            sort={{ key: list.query.sort, direction: list.query.direction }}
            onSortChange={(key) => list.toggleSort(key as VehicleSortKey)}
          />
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            total={result.total}
            pageSize={PAGE_SIZE}
            onPageChange={list.setPage}
          />
        </>
      )}

      <TransferVehiclesModal
        open={transferring}
        onClose={() => setTransferring(false)}
        onDone={() => setSelected(new Set())}
        vehicleIds={selectedIds}
        currentFleetId={fleet.id}
        fleets={fleets.data}
      />

      <NewVehicleModal
        open={creating}
        onClose={() => setCreating(false)}
        fleets={fleets.data}
        defaultFleetId={fleet.id}
      />
    </>
  );
}
