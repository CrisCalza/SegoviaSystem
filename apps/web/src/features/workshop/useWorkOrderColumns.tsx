import { Link } from 'react-router';
import { workOrderPath } from '@/app/paths';
import type { TableColumn } from '@/components/ui';
import { formatWorkOrderNumber, type WorkOrder } from '@/domain';
import { useEmployees } from '@/features/employees/api';
import { useAllVehicles } from '@/features/vehicles/api';
import { es } from '@/i18n/es';
import { formatDate, formatUsd } from '@/lib/format';
import { useWorkOrderTotals } from './api';
import { WorkOrderStatusBadge } from './WorkshopBadges';

/** The table of work orders, shared by the list and the vehicle tab. */
export function useWorkOrderColumns(options: { showVehicle: boolean }): TableColumn<WorkOrder>[] {
  const t = es.workshop.workOrders;
  const vehicles = useAllVehicles();
  const employees = useEmployees();
  const totals = useWorkOrderTotals();
  const vehicleLabel = (id: string) => {
    const v = vehicles.data?.find((x) => x.id === id);
    return v ? `${v.internalCode} · ${v.plate}` : '';
  };
  return [
    {
      key: 'number',
      header: t.columns.number,
      primary: true,
      render: (w) => (
        <Link
          to={workOrderPath(w.id)}
          className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline sm:min-h-0"
        >
          {formatWorkOrderNumber(w.number)}
        </Link>
      ),
    },
    ...(options.showVehicle
      ? [
          {
            key: 'vehicle',
            header: t.columns.vehicle,
            render: (w: WorkOrder) => vehicleLabel(w.vehicleId),
          },
        ]
      : []),
    {
      key: 'mechanic',
      header: t.columns.mechanic,
      hideOnMobile: true,
      render: (w) => employees.data?.find((e) => e.id === w.mechanicId)?.fullName ?? '',
    },
    {
      key: 'status',
      header: t.columns.status,
      render: (w) => <WorkOrderStatusBadge status={w.status} />,
    },
    {
      key: 'dates',
      header: t.columns.dates,
      hideOnMobile: true,
      render: (w) =>
        w.closedOn
          ? `${formatDate(w.openedOn)} – ${formatDate(w.closedOn)}`
          : formatDate(w.openedOn),
    },
    {
      key: 'total',
      header: t.columns.total,
      align: 'right',
      render: (w) => formatUsd(totals.data?.find((x) => x.workOrderId === w.id)?.totalCost ?? 0),
    },
  ];
}
