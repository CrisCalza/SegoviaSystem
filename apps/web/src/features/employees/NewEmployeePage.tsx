import { useNavigate } from 'react-router';
import { EMPLOYEES_PATH, employeePath } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Breadcrumbs,
  Card,
  ErrorState,
  LoadingSkeleton,
  Skeleton,
  useToast,
} from '@/components/ui';
import { es } from '@/i18n/es';
import { useCreateEmployee, useEmployeeRoles, useEmployees } from './api';
import { EmployeeForm } from './EmployeeForm';

/** /empleados/nuevo (employees.manage). */
export function NewEmployeePage() {
  const t = es.employees;
  const roles = useEmployeeRoles();
  const employees = useEmployees();
  const create = useCreateEmployee();
  const toast = useToast();
  const navigate = useNavigate();

  return (
    <>
      <Breadcrumbs
        label={es.vehicles.breadcrumbLabel}
        items={[{ label: t.title, to: EMPLOYEES_PATH }, { label: t.createTitle }]}
      />
      <PageHeader title={t.createTitle} />
      <Card className="max-w-3xl">
        {roles.isPending || employees.isPending ? (
          <LoadingSkeleton>
            <Skeleton className="h-48 w-full" />
          </LoadingSkeleton>
        ) : roles.isError || employees.isError ? (
          <ErrorState onRetry={() => void roles.refetch()} />
        ) : (
          <EmployeeForm
            employee={null}
            roles={roles.data}
            employees={employees.data.filter((e) => e.isActive)}
            submitLabel={es.common.create}
            onCancel={() => navigate(EMPLOYEES_PATH)}
            onSubmit={async (values) => {
              const created = await create.mutateAsync(values);
              toast.show(t.created(created.fullName), 'success');
              navigate(employeePath(created.id));
            }}
          />
        )}
      </Card>
    </>
  );
}
