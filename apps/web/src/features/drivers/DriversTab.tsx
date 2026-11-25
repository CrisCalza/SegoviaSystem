import { useState } from 'react';
import { Link } from 'react-router';
import { employeePath } from '@/app/paths';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PlusIcon,
  Table,
  TableSkeleton,
  useToast,
  type TableColumn,
} from '@/components/ui';
import type { Vehicle, VehicleDriverAssignment } from '@/domain';
import { useEmployees } from '@/features/employees/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { formatDate } from '@/lib/format';
import { useEndDriverAssignment, useVehicleDrivers } from './api';
import { AssignDriverModal } from './AssignDriverModal';

/**
 * "Pilotos" tab of the vehicle (process 6): the current driver, the whole history with dates,
 * and Asignar piloto / Terminar asignación for vehicles.edit.
 */
export function DriversTab({ vehicle }: { vehicle: Vehicle }) {
  const t = es.drivers;
  const history = useVehicleDrivers(vehicle.id);
  const employees = useEmployees();
  const end = useEndDriverAssignment(vehicle.id);
  const canEdit = useCan('vehicles.edit');
  const toast = useToast();
  const [assigning, setAssigning] = useState(false);
  const [ending, setEnding] = useState(false);

  if (history.isPending || employees.isPending) return <TableSkeleton rows={3} />;
  if (history.isError || employees.isError) {
    return (
      <ErrorState
        onRetry={() => {
          void history.refetch();
          void employees.refetch();
        }}
      />
    );
  }

  const nameOf = (id: string) => employees.data.find((e) => e.id === id)?.fullName ?? '—';
  const current = history.data.find((a) => a.assignedTo === null) ?? null;
  const outOfService = vehicle.status === 'out_of_service';

  const columns: TableColumn<VehicleDriverAssignment>[] = [
    {
      key: 'driver',
      header: t.columns.driver,
      primary: true,
      render: (a) => (
        <Link
          to={employeePath(a.employeeId)}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {nameOf(a.employeeId)}
        </Link>
      ),
    },
    { key: 'from', header: t.columns.from, render: (a) => formatDate(a.assignedFrom) },
    {
      key: 'to',
      header: t.columns.to,
      render: (a) => (a.assignedTo ? formatDate(a.assignedTo) : '—'),
    },
    {
      key: 'state',
      header: t.columns.state,
      render: (a) =>
        a.assignedTo === null ? (
          <Badge tone="primary">{t.current}</Badge>
        ) : (
          <Badge tone="neutral">{t.closed}</Badge>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-section">{t.currentTitle}</h2>
            {current ? (
              <p className="mt-2">
                <Link
                  to={employeePath(current.employeeId)}
                  className="font-semibold text-primary underline-offset-4 hover:underline"
                >
                  {nameOf(current.employeeId)}
                </Link>
                <span className="ml-2 text-sm text-muted">
                  {t.since(formatDate(current.assignedFrom))}
                </span>
              </p>
            ) : (
              <p className="mt-2 text-muted">{t.noCurrent}</p>
            )}
            {canEdit && outOfService && <p className="mt-2 text-sm text-muted">{t.outOfService}</p>}
          </div>
          {canEdit && (
            <div className="flex flex-wrap gap-3">
              {current && (
                <Button variant="secondary" onClick={() => setEnding(true)}>
                  {t.end}
                </Button>
              )}
              {!outOfService && (
                <Button icon={<PlusIcon />} onClick={() => setAssigning(true)}>
                  {t.assign}
                </Button>
              )}
            </div>
          )}
        </div>
      </Card>

      <section aria-labelledby="drivers-history" className="flex flex-col gap-3">
        <h2 id="drivers-history" className="text-section">
          {t.historyTitle}
        </h2>
        <Table
          caption={t.historyCaption}
          columns={columns}
          rows={history.data}
          getRowKey={(a) => a.id}
          empty={<EmptyState title={t.historyEmpty} />}
        />
      </section>

      <AssignDriverModal
        open={assigning}
        onClose={() => setAssigning(false)}
        vehicleId={vehicle.id}
        history={history.data}
        employees={employees.data}
      />
      <ConfirmDialog
        open={ending}
        title={t.endTitle}
        message={current ? t.endMessage(nameOf(current.employeeId)) : ''}
        confirmLabel={t.end}
        destructive
        loading={end.isPending}
        onCancel={() => setEnding(false)}
        onConfirm={() =>
          end.mutate(undefined, {
            onSuccess: () => {
              setEnding(false);
              toast.show(t.ended, 'success');
            },
            onError: (error) => {
              setEnding(false);
              toast.show(errorMessage(error), 'error');
            },
          })
        }
      />
    </div>
  );
}
