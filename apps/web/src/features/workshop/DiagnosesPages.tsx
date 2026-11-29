import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { DIAGNOSES_PATH, NEW_DIAGNOSIS_PATH, diagnosisPath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Breadcrumbs,
  Button,
  buttonClasses,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PlusIcon,
  Select,
  Table,
  TableSkeleton,
  Textarea,
  useToast,
  type TableColumn,
} from '@/components/ui';
import { DIAGNOSIS_STATUSES, DIAGNOSIS_STATUS_LABELS, type Diagnosis } from '@/domain';
import { useEmployees } from '@/features/employees/api';
import { useAllVehicles } from '@/features/vehicles/api';
import { useCan, useCurrentUser } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { todayIso } from '@/lib/calendar';
import { errorMessage } from '@/lib/error-message';
import { formatDate } from '@/lib/format';
import { useDiagnoses, useDiagnosisActions } from './api';
import { DiagnosisStatusBadge } from './WorkshopBadges';

function useParamSetter() {
  const [params, setParams] = useSearchParams();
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
  return { params, set, clear: () => setParams({}, { replace: true }) };
}

/** /diagnosticos: vehicle, date, who reported it and state; filters in the URL. */
export function DiagnosesPage() {
  const t = es.workshop.diagnoses;
  const diagnoses = useDiagnoses();
  const vehicles = useAllVehicles();
  const employees = useEmployees();
  const canCreate = useCan('diagnoses.create');
  const { params, set, clear } = useParamSetter();
  const status = params.get('estado') ?? '';
  const vehicleId = params.get('vehiculo') ?? '';
  const rows = useMemo(
    () =>
      (diagnoses.data ?? []).filter(
        (d) => (!status || d.status === status) && (!vehicleId || d.vehicleId === vehicleId),
      ),
    [diagnoses.data, status, vehicleId],
  );
  const vehicleLabel = (id: string) => {
    const v = vehicles.data?.find((x) => x.id === id);
    return v ? `${v.internalCode} · ${v.plate}` : '';
  };
  const personName = (id: string) => employees.data?.find((e) => e.id === id)?.fullName ?? '';

  const columns: TableColumn<Diagnosis>[] = [
    {
      key: 'vehicle',
      header: t.columns.vehicle,
      primary: true,
      render: (d) => (
        <Link
          to={diagnosisPath(d.id)}
          className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline sm:min-h-0"
        >
          {vehicleLabel(d.vehicleId)}
        </Link>
      ),
    },
    {
      key: 'findings',
      header: t.columns.findings,
      hideOnMobile: true,
      render: (d) => <span className="line-clamp-2">{d.findings}</span>,
    },
    { key: 'date', header: t.columns.date, render: (d) => formatDate(d.diagnosedOn) },
    {
      key: 'reported',
      header: t.columns.reportedBy,
      hideOnMobile: true,
      render: (d) => personName(d.reportedBy),
    },
    {
      key: 'status',
      header: t.columns.status,
      render: (d) => <DiagnosisStatusBadge status={d.status} />,
    },
  ];
  const newButton = canCreate ? (
    <Link to={NEW_DIAGNOSIS_PATH} className={buttonClasses('primary')}>
      <PlusIcon />
      {t.newDiagnosis}
    </Link>
  ) : undefined;
  const pending = diagnoses.isPending || vehicles.isPending || employees.isPending;

  return (
    <>
      <PageHeader title={t.title} description={t.description} actions={newButton} />
      <search className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[1_1_10rem]">
          <Select
            label={t.statusFilter}
            placeholder={t.allStatuses}
            options={DIAGNOSIS_STATUSES.map((s) => ({
              value: s,
              label: DIAGNOSIS_STATUS_LABELS[s],
            }))}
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
      </search>
      {pending ? (
        <TableSkeleton />
      ) : diagnoses.isError ? (
        <ErrorState onRetry={() => void diagnoses.refetch()} />
      ) : diagnoses.data.length === 0 ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} action={newButton} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={t.noResultsTitle}
          description={t.noResultsDescription}
          action={
            <Button variant="secondary" onClick={clear}>
              {es.vehicles.clearFilters}
            </Button>
          }
        />
      ) : (
        <Table caption={t.tableCaption} columns={columns} rows={rows} getRowKey={(d) => d.id} />
      )}
    </>
  );
}

const v = es.validation;
const schema = z.object({
  vehicleId: z.string().min(1, v.required),
  reportedBy: z.string().min(1, v.required),
  diagnosedOn: z.string().min(1, v.required),
  mileageKm: z
    .string()
    .trim()
    .refine((x) => x === '' || /^\d+$/.test(x), v.required)
    .transform((x) => (x === '' ? null : Number(x))),
  findings: z.string().trim().min(1, v.required).max(2000, v.maxLength(2000)),
  notes: z
    .string()
    .trim()
    .max(1000, v.maxLength(1000))
    .transform((x) => (x === '' ? null : x)),
});
type FormInput = z.input<typeof schema>;
type FormValues = z.output<typeof schema>;

/**
 * /diagnosticos/nuevo (diagnoses.create). ?vehiculo= preselects the vehicle (button on the
 * vehicle page); the reporter defaults to the employee linked to the signed-in account.
 */
export function NewDiagnosisPage() {
  const t = es.workshop.diagnoses;
  const vehicles = useAllVehicles();
  const employees = useEmployees();
  const { data: user } = useCurrentUser();
  const actions = useDiagnosisActions();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const me = employees.data?.find((e) => e.profileId === user?.id && e.isActive);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    values: {
      vehicleId: params.get('vehiculo') ?? '',
      reportedBy: me?.id ?? '',
      diagnosedOn: todayIso(),
      mileageKm: '',
      findings: '',
      notes: '',
    },
  });

  const submit = handleSubmit(async (values) => {
    try {
      const created = await actions.create.mutateAsync(values);
      toast.show(t.created, 'success');
      navigate(diagnosisPath(created.id));
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: DIAGNOSES_PATH }, { label: t.createTitle }]}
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
              options={(vehicles.data ?? []).map((x) => ({
                value: x.id,
                label: `${x.internalCode} · ${x.plate}`,
              }))}
              error={errors.vehicleId?.message}
              {...register('vehicleId')}
            />
            <Select
              label={t.fields.reportedBy}
              required
              placeholder={es.vehicles.select}
              options={(employees.data ?? [])
                .filter((e) => e.isActive)
                .map((e) => ({ value: e.id, label: e.fullName }))}
              error={errors.reportedBy?.message}
              {...register('reportedBy')}
            />
            <Input
              label={t.fields.diagnosedOn}
              type="date"
              required
              max={todayIso()}
              error={errors.diagnosedOn?.message}
              {...register('diagnosedOn')}
            />
            <Input
              label={t.fields.mileageKm}
              inputMode="numeric"
              error={errors.mileageKm?.message}
              {...register('mileageKm')}
            />
          </div>
          <Textarea
            label={t.fields.findings}
            required
            rows={3}
            error={errors.findings?.message}
            {...register('findings')}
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
              onClick={() => navigate(DIAGNOSES_PATH)}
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
