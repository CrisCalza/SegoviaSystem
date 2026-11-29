import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { NEW_WORK_ORDER_PATH, WORK_ORDERS_PATH, workOrderPath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Breadcrumbs,
  Button,
  buttonClasses,
  Card,
  EmptyState,
  ErrorState,
  PlusIcon,
  Select,
  Table,
  TableSkeleton,
  Textarea,
  useToast,
} from '@/components/ui';
import { formatWorkOrderNumber, WORK_ORDER_STATUSES, WORK_ORDER_STATUS_LABELS } from '@/domain';
import { useEmployees } from '@/features/employees/api';
import { useAllVehicles } from '@/features/vehicles/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useWorkOrderActions, useWorkOrders } from './api';
import { useWorkOrderColumns } from './useWorkOrderColumns';

/** Filter value for "open or in progress" (the dashboard links here). */
const ACTIVE = 'activas';

/** /ordenes-de-trabajo: number, vehicle, mechanic, state, dates and cost; filters in the URL. */
export function WorkOrdersPage() {
  const t = es.workshop.workOrders;
  const orders = useWorkOrders();
  const vehicles = useAllVehicles();
  const employees = useEmployees();
  const canCreate = useCan('workorders.create');
  const columns = useWorkOrderColumns({ showVehicle: true });
  const [params, setParams] = useSearchParams();
  const status = params.get('estado') ?? '';
  const vehicleId = params.get('vehiculo') ?? '';
  const mechanicId = params.get('mecanico') ?? '';
  const set = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  const rows = useMemo(
    () =>
      (orders.data ?? []).filter(
        (w) =>
          (!status ||
            w.status === status ||
            (status === ACTIVE && (w.status === 'open' || w.status === 'in_progress'))) &&
          (!vehicleId || w.vehicleId === vehicleId) &&
          (!mechanicId || w.mechanicId === mechanicId),
      ),
    [orders.data, status, vehicleId, mechanicId],
  );
  const newButton = canCreate ? (
    <Link to={NEW_WORK_ORDER_PATH} className={buttonClasses('primary')}>
      <PlusIcon />
      {t.newOrder}
    </Link>
  ) : undefined;
  const pending = orders.isPending || vehicles.isPending || employees.isPending;

  return (
    <>
      <PageHeader title={t.title} description={t.description} actions={newButton} />
      <search className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[1_1_10rem]">
          <Select
            label={t.statusFilter}
            placeholder={t.allStatuses}
            options={[
              { value: ACTIVE, label: t.activeStatuses },
              ...WORK_ORDER_STATUSES.map((s) => ({
                value: s,
                label: WORK_ORDER_STATUS_LABELS[s],
              })),
            ]}
            value={status}
            onChange={(e) => set('estado', e.target.value)}
          />
        </div>
        <div className="min-w-0 flex-[2_1_14rem]">
          <Select
            label={t.vehicleFilter}
            placeholder={t.allVehicles}
            options={(vehicles.data ?? []).map((v) => ({
              value: v.id,
              label: `${v.internalCode} · ${v.plate}`,
            }))}
            value={vehicleId}
            onChange={(e) => set('vehiculo', e.target.value)}
          />
        </div>
        <div className="min-w-0 flex-[2_1_12rem]">
          <Select
            label={t.mechanicFilter}
            placeholder={t.allMechanics}
            options={(employees.data ?? [])
              .filter((e) => e.roleCode === 'mechanic')
              .map((e) => ({ value: e.id, label: e.fullName }))}
            value={mechanicId}
            onChange={(e) => set('mecanico', e.target.value)}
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
        <Table caption={t.tableCaption} columns={columns} rows={rows} getRowKey={(w) => w.id} />
      )}
    </>
  );
}

const v = es.validation;
const schema = z.object({
  vehicleId: z.string().min(1, v.required),
  mechanicId: z.string().min(1, v.required),
  description: z.string().trim().min(1, v.required).max(2000, v.maxLength(2000)),
  notes: z
    .string()
    .trim()
    .max(1000, v.maxLength(1000))
    .transform((x) => (x === '' ? null : x)),
});
type FormInput = z.input<typeof schema>;
type FormValues = z.output<typeof schema>;

/** /ordenes-de-trabajo/nueva (workorders.create): a manual order, without origin. */
export function NewWorkOrderPage() {
  const t = es.workshop.workOrders;
  const vehicles = useAllVehicles();
  const employees = useEmployees();
  const actions = useWorkOrderActions();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    values: { vehicleId: params.get('vehiculo') ?? '', mechanicId: '', description: '', notes: '' },
  });

  const submit = handleSubmit(async (values) => {
    try {
      const created = await actions.create.mutateAsync(values);
      toast.show(t.created(formatWorkOrderNumber(created.number)), 'success');
      navigate(workOrderPath(created.id));
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: WORK_ORDERS_PATH }, { label: t.createTitle }]}
      />
      <PageHeader title={t.createTitle} />
      <Card className="max-w-3xl">
        <form noValidate onSubmit={submit} className="flex flex-col gap-5">
          <p className="text-sm text-muted">{es.common.requiredHint}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Select
              label={t.fields.vehicle}
              required
              placeholder={es.vehicles.select}
              options={(vehicles.data ?? [])
                .filter((x) => x.status !== 'out_of_service')
                .map((x) => ({
                  value: x.id,
                  label: `${x.internalCode} · ${x.plate}`,
                }))}
              error={errors.vehicleId?.message}
              {...register('vehicleId')}
            />
            <Select
              label={t.fields.mechanic}
              required
              placeholder={es.vehicles.select}
              options={(employees.data ?? [])
                .filter((e) => e.isActive && e.roleCode === 'mechanic')
                .map((e) => ({ value: e.id, label: e.fullName }))}
              error={errors.mechanicId?.message}
              {...register('mechanicId')}
            />
          </div>
          <Textarea
            label={t.fields.description}
            required
            rows={3}
            error={errors.description?.message}
            {...register('description')}
          />
          <Textarea
            label={t.fields.notes}
            rows={2}
            error={errors.notes?.message}
            {...register('notes')}
          />
          {errors.root?.message && (
            <p role="alert" className="text-sm text-danger">
              {errors.root.message}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3 max-sm:[&>*]:flex-1">
            <Button
              variant="secondary"
              onClick={() => navigate(WORK_ORDERS_PATH)}
              disabled={isSubmitting}
            >
              {es.common.cancel}
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {es.common.create}
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}
