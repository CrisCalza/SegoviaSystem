import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { FLEETS_PATH, fleetVehiclesPath, vehiclePath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Breadcrumbs,
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Pagination,
  PlusIcon,
  Select,
  Switch,
  Table,
  VehicleStatusBadge,
  type TableColumn,
} from '@/components/ui';
import { VEHICLE_TYPE_LABELS, type Vehicle, type VehicleStatus } from '@/domain';
import { useFleetsWithStats } from '@/features/fleets/api';
import { es } from '@/i18n/es';
import { useScheduledMaintenances } from '@/features/maintenances/api';
import { getMaintenanceState } from '@/features/maintenances/dates';
import { nextMaintenanceByVehicle } from '@/features/maintenances/maintenance-alerts';
import { MaintenanceStatusBadge } from '@/features/maintenances/MaintenanceStatusBadge';
import { todayIso } from '@/lib/calendar';
import { formatDate } from '@/lib/format';
import { useVehiclesByFleet } from './api';
import { NewVehicleModal } from './NewVehicleModal';
import { useVehicleListParams } from './useVehicleListParams';
import { VehicleThumbnail } from './VehicleThumbnail';
import {
  PAGE_SIZE,
  queryVehicles,
  STATUS_OPTIONS,
  VEHICLE_SORT_KEYS,
  type VehicleMaintenanceContext,
  type VehicleSortKey,
} from './vehicle-query';

const c = es.vehicles.columns;

function buildColumns(ctx: VehicleMaintenanceContext): TableColumn<Vehicle>[] {
  return [
    {
      key: 'internalCode',
      header: c.internalCode,
      sortable: true,
      primary: true,
      render: (v) => (
        <span className="inline-flex items-center gap-3">
          <VehicleThumbnail vehicle={v} />
          <Link
            to={vehiclePath(v.id)}
            className="inline-flex min-h-touch items-center font-medium whitespace-nowrap text-primary underline-offset-4 hover:underline"
          >
            {v.internalCode}
          </Link>
        </span>
      ),
    },
    {
      key: 'plate',
      header: c.plate,
      sortable: true,
      render: (v) => <span className="font-medium whitespace-nowrap">{v.plate}</span>,
    },
    {
      key: 'brandModel',
      header: c.brandModel,
      sortable: true,
      render: (v) => `${v.brand} ${v.model}`,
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
  const today = todayIso();

  const context = useMemo<VehicleMaintenanceContext>(
    () => ({ nextByVehicle: nextMaintenanceByVehicle(scheduled.data ?? []), today }),
    [scheduled.data, today],
  );
  const columns = useMemo(() => buildColumns(context), [context]);
  const result = useMemo(
    () =>
      vehicles.data && scheduled.data ? queryVehicles(vehicles.data, list.query, context) : null,
    [vehicles.data, scheduled.data, list.query, context],
  );

  if (fleets.isPending) return <LoadingState />;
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
    list.query.search !== '' || list.query.status !== null || list.query.overdueOnly;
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
            <div className="flex items-end">
              <Button icon={<PlusIcon />} onClick={() => setCreating(true)}>
                {t.newVehicle}
              </Button>
            </div>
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
            label={t.statusFilter}
            placeholder={es.common.all}
            options={STATUS_OPTIONS}
            value={list.query.status ?? ''}
            onChange={(e) => list.setStatus((e.target.value || null) as VehicleStatus | null)}
          />
        </div>
        <div className="flex min-h-control items-end">
          <Switch
            label={t.overdueFilter}
            checked={list.query.overdueOnly}
            onChange={list.setOverdueOnly}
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
      </search>

      {vehicles.isPending || scheduled.isPending ? (
        <LoadingState />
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
            <Button icon={<PlusIcon />} onClick={() => setCreating(true)}>
              {t.newVehicle}
            </Button>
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
          <Table
            caption={t.tableCaption(fleet.name)}
            columns={columns}
            rows={result.rows}
            getRowKey={(v) => v.id}
            dense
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

      <NewVehicleModal
        open={creating}
        onClose={() => setCreating(false)}
        fleets={fleets.data}
        defaultFleetId={fleet.id}
      />
    </>
  );
}
