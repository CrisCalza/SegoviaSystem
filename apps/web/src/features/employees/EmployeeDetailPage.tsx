import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { EMPLOYEES_PATH, vehiclePath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  Modal,
  Select,
  Skeleton,
  TrashIcon,
  useToast,
} from '@/components/ui';
import { RuleError } from '@/data';
import type { Employee } from '@/domain';
import { useEmployeeCurrentVehicles } from '@/features/drivers/api';
import { useUsers } from '@/features/users/api';
import { useAllVehicles } from '@/features/vehicles/api';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { formatDate } from '@/lib/format';
import {
  useDeleteEmployee,
  useEmployee,
  useEmployeeRoles,
  useEmployees,
  useLinkEmployeeAccount,
  useUpdateEmployee,
} from './api';
import { EmployeeForm } from './EmployeeForm';

/** /empleados/:id: data and role, supervisor, account link (users.manage) and current vehicles. */
export function EmployeeDetailPage() {
  const t = es.employees;
  const { employeeId = '' } = useParams();
  const employee = useEmployee(employeeId);
  const employees = useEmployees();
  const roles = useEmployeeRoles();
  const update = useUpdateEmployee();
  const remove = useDeleteEmployee();
  const canManage = useCan('employees.manage');
  const canLink = useCan('users.manage');
  const toast = useToast();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const [inUse, setInUse] = useState(false);

  if (employee.isPending || employees.isPending || roles.isPending) {
    return (
      <LoadingSkeleton>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-6 h-64 w-full" />
      </LoadingSkeleton>
    );
  }
  if (employee.isError || employees.isError || roles.isError) {
    return <ErrorState onRetry={() => void employee.refetch()} />;
  }
  if (!employee.data) {
    return (
      <EmptyState
        title={t.notFoundTitle}
        description={t.notFoundDescription}
        action={
          <Link to={EMPLOYEES_PATH} className="text-primary underline underline-offset-4">
            {t.title}
          </Link>
        }
      />
    );
  }

  const e = employee.data;
  const roleName = roles.data.find((r) => r.id === e.roleId)?.name ?? '';

  function confirmDelete() {
    remove.mutate(e.id, {
      onSuccess: () => {
        toast.show(t.deleted(e.fullName), 'success');
        navigate(EMPLOYEES_PATH);
      },
      onError: (error) => {
        setDeleting(false);
        if (error instanceof RuleError && error.code === 'in_use') setInUse(true);
        else toast.show(errorMessage(error), 'error');
      },
    });
  }

  function deactivate() {
    update.mutate(
      { id: e.id, input: { isActive: false } },
      {
        onSuccess: () => {
          setInUse(false);
          toast.show(t.deactivated(e.fullName), 'success');
        },
        onError: (error) => toast.show(errorMessage(error), 'error'),
      },
    );
  }

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: EMPLOYEES_PATH }, { label: e.fullName }]}
      />
      <PageHeader
        title={e.fullName}
        description={roleName}
        badge={
          e.isActive ? (
            <Badge tone="primary">{t.active}</Badge>
          ) : (
            <Badge tone="neutral">{t.inactive}</Badge>
          )
        }
        actions={
          canManage ? (
            <Button variant="danger-outline" icon={<TrashIcon />} onClick={() => setDeleting(true)}>
              {t.deleteEmployee}
            </Button>
          ) : undefined
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <h2 className="mb-5 text-section">{t.dataTitle}</h2>
          {canManage ? (
            <EmployeeForm
              key={e.updatedAt}
              employee={e}
              roles={roles.data}
              employees={employees.data}
              submitLabel={es.common.saveChanges}
              onSubmit={async (values) => {
                await update.mutateAsync({ id: e.id, input: values });
                toast.show(t.saved, 'success');
              }}
            />
          ) : (
            <EmployeeSummary employee={e} employees={employees.data} roleName={roleName} />
          )}
        </Card>
        <div className="flex flex-col gap-6">
          {e.roleCode === 'driver' && <CurrentVehicles employeeId={e.id} />}
          {canLink && <AccountLink employee={e} employees={employees.data} />}
        </div>
      </div>

      <ConfirmDialog
        open={deleting}
        title={t.deleteTitle(e.fullName)}
        message={t.deleteMessage}
        confirmLabel={es.common.delete}
        destructive
        loading={remove.isPending}
        onCancel={() => setDeleting(false)}
        onConfirm={confirmDelete}
      />
      <Modal
        open={inUse}
        onClose={() => setInUse(false)}
        title={t.inUseTitle}
        description={t.inUseMessage}
        role="alertdialog"
        footer={
          <>
            <Button variant="secondary" onClick={() => setInUse(false)}>
              {es.common.cancel}
            </Button>
            {e.isActive && (
              <Button onClick={deactivate} loading={update.isPending}>
                {t.deactivate}
              </Button>
            )}
          </>
        }
      />
    </>
  );
}

function EmployeeSummary({
  employee,
  employees,
  roleName,
}: {
  employee: Employee;
  employees: Employee[];
  roleName: string;
}) {
  const t = es.employees;
  const supervisor = employees.find((x) => x.id === employee.supervisorId)?.fullName;
  const rows: Array<[string, string]> = [
    [t.fields.fullName, employee.fullName],
    [t.fields.phone, employee.phone ?? '—'],
    [t.fields.role, roleName],
    [t.fields.supervisor, supervisor ?? t.noSupervisor],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A driver's current vehicles (a driver may have several). */
function CurrentVehicles({ employeeId }: { employeeId: string }) {
  const t = es.employees;
  const assignments = useEmployeeCurrentVehicles(employeeId);
  const vehicles = useAllVehicles();
  return (
    <Card>
      <h2 className="mb-4 text-section">{t.vehiclesTitle}</h2>
      {assignments.isPending || vehicles.isPending ? (
        <LoadingSkeleton>
          <Skeleton className="h-6 w-48" />
        </LoadingSkeleton>
      ) : assignments.isError || vehicles.isError ? (
        <ErrorState onRetry={() => void assignments.refetch()} />
      ) : assignments.data.length === 0 ? (
        <p className="text-muted">{t.vehiclesEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {assignments.data.map((a) => {
            const v = vehicles.data.find((x) => x.id === a.vehicleId);
            return (
              <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2">
                <Link
                  to={vehiclePath(a.vehicleId)}
                  className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline"
                >
                  {v ? `${v.internalCode} · ${v.plate}` : a.vehicleId}
                </Link>
                <span className="text-sm text-muted">{t.since(formatDate(a.assignedFrom))}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** Link to an app account: only users.manage (the database trigger checks it too). */
function AccountLink({ employee, employees }: { employee: Employee; employees: Employee[] }) {
  const t = es.employees;
  const users = useUsers();
  const link = useLinkEmployeeAccount();
  const toast = useToast();
  const [value, setValue] = useState(employee.profileId ?? '');
  const takenByOthers = new Set(
    employees.filter((x) => x.id !== employee.id && x.profileId).map((x) => x.profileId),
  );
  const options = (users.data ?? [])
    .filter((u) => !takenByOthers.has(u.id))
    .map((u) => ({ value: u.id, label: `${u.fullName} (${u.email})` }));

  return (
    <Card>
      <h2 className="text-section">{t.accountTitle}</h2>
      <p className="mt-1 mb-4 text-sm text-muted">{t.accountDescription}</p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[1_1_14rem]">
          <Select
            label={t.accountLabel}
            placeholder={t.accountNone}
            options={options}
            value={value}
            disabled={users.isPending}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <Button
          variant="secondary"
          loading={link.isPending}
          disabled={value === (employee.profileId ?? '')}
          onClick={() =>
            link.mutate(
              { id: employee.id, profileId: value || null },
              {
                onSuccess: () => toast.show(t.accountSaved, 'success'),
                onError: (error) => toast.show(errorMessage(error), 'error'),
              },
            )
          }
        >
          {es.common.save}
        </Button>
      </div>
    </Card>
  );
}
