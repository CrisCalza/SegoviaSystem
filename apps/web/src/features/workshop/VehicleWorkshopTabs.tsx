import { Link } from 'react-router';
import { partPath, workOrderPath } from '@/app/paths';
import { EmptyState, ErrorState, Table, TableSkeleton, type TableColumn } from '@/components/ui';
import { formatWorkOrderNumber, type VehiclePartHistoryRow, type Vehicle } from '@/domain';
import { useParts } from '@/features/parts/api';
import { es } from '@/i18n/es';
import { formatDate, formatUsd } from '@/lib/format';
import { usePartHistory, useWorkOrders } from './api';
import { useWorkOrderColumns } from './useWorkOrderColumns';

/** Ficha → Órdenes de trabajo: the work orders of this vehicle. */
export function VehicleWorkOrdersTab({ vehicle }: { vehicle: Vehicle }) {
  const t = es.workshop;
  const orders = useWorkOrders();
  const columns = useWorkOrderColumns({ showVehicle: false });
  if (orders.isPending) return <TableSkeleton />;
  if (orders.isError) return <ErrorState onRetry={() => void orders.refetch()} />;
  const rows = orders.data.filter((w) => w.vehicleId === vehicle.id);
  if (rows.length === 0) return <EmptyState title={t.vehicleTabs.workOrdersEmpty} />;
  return (
    <Table
      caption={t.workOrders.tableCaption}
      columns={columns}
      rows={rows}
      getRowKey={(w) => w.id}
    />
  );
}

/** Ficha → Historial de repuestos: read only, from the view vehicle_part_history. */
export function VehiclePartHistoryTab({ vehicle }: { vehicle: Vehicle }) {
  const t = es.workshop;
  const history = usePartHistory(vehicle.id);
  const parts = useParts();
  if (history.isPending || parts.isPending) return <TableSkeleton />;
  if (history.isError) return <ErrorState onRetry={() => void history.refetch()} />;
  if (history.data.length === 0) return <EmptyState title={t.vehicleTabs.partHistoryEmpty} />;
  const partOf = (id: string) => parts.data?.find((p) => p.id === id);
  const columns: TableColumn<VehiclePartHistoryRow>[] = [
    {
      key: 'part',
      header: t.workOrders.part,
      primary: true,
      render: (r) => (
        <Link
          to={partPath(r.partId)}
          className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline sm:min-h-0"
        >
          {partOf(r.partId)?.internalCode} · {partOf(r.partId)?.name}
        </Link>
      ),
    },
    {
      key: 'order',
      header: t.vehicleTabs.workOrder,
      render: (r) => (
        <Link
          to={workOrderPath(r.workOrderId)}
          className="inline-flex min-h-touch items-center text-primary underline-offset-4 hover:underline sm:min-h-0"
        >
          {formatWorkOrderNumber(r.workOrderNumber)}
        </Link>
      ),
    },
    {
      key: 'date',
      header: t.vehicleTabs.closedOn,
      hideOnMobile: true,
      render: (r) => (r.closedOn ? formatDate(r.closedOn) : '—'),
    },
    { key: 'qty', header: t.workOrders.quantity, align: 'right', render: (r) => r.quantity },
    {
      key: 'cost',
      header: t.workOrders.subtotal,
      align: 'right',
      hideOnMobile: true,
      render: (r) => formatUsd(r.quantity * r.unitCost),
    },
  ];
  return (
    <Table
      caption={t.vehicleTabs.partHistoryCaption}
      columns={columns}
      rows={history.data}
      getRowKey={(r) => `${r.workOrderId}-${r.partId}`}
    />
  );
}
