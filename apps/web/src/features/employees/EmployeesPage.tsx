import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { employeePath, NEW_EMPLOYEE_PATH } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Badge,
  Button,
  buttonClasses,
  EmptyState,
  ErrorState,
  Input,
  PlusIcon,
  Select,
  Table,
  TableSkeleton,
  type TableColumn,
} from '@/components/ui';
import { foldText, type Employee } from '@/domain';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { useEmployeeRoles, useEmployees } from './api';

/**
 * Empleados: name, role, supervisor, state and whether they have an app account. Search and the
 * role filter live in the URL (?q=&rol=), so reload and Back keep them.
 */
export function EmployeesPage() {
  const t = es.employees;
  const employees = useEmployees();
  const roles = useEmployeeRoles();
  const canManage = useCan('employees.manage');
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const roleId = params.get('rol') ?? '';

  const setParam = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const rows = useMemo(() => {
    const terms = foldText(search).split(/\s+/).filter(Boolean);
    return (employees.data ?? []).filter((e) => {
      if (roleId && e.roleId !== roleId) return false;
      const haystack = foldText(`${e.fullName} ${e.phone ?? ''}`);
      return terms.every((term) => haystack.includes(term));
    });
  }, [employees.data, search, roleId]);

  const nameOf = (id: string | null) =>
    id ? (employees.data?.find((e) => e.id === id)?.fullName ?? '—') : '—';
  const roleName = (id: string) => roles.data?.find((r) => r.id === id)?.name ?? '';

  const columns: TableColumn<Employee>[] = [
    {
      key: 'name',
      header: t.columns.name,
      primary: true,
      render: (e) => (
        <Link
          to={employeePath(e.id)}
          className="inline-flex min-h-touch items-center font-semibold text-primary underline-offset-4 hover:underline sm:min-h-0"
        >
          {e.fullName}
        </Link>
      ),
    },
    { key: 'role', header: t.columns.role, render: (e) => roleName(e.roleId) },
    { key: 'supervisor', header: t.columns.supervisor, render: (e) => nameOf(e.supervisorId) },
    {
      key: 'status',
      header: t.columns.status,
      render: (e) =>
        e.isActive ? (
          <Badge tone="primary">{t.active}</Badge>
        ) : (
          <Badge tone="neutral">{t.inactive}</Badge>
        ),
    },
    {
      key: 'account',
      header: t.columns.account,
      hideOnMobile: true,
      render: (e) =>
        e.profileId ? t.hasAccount : <span className="text-muted">{t.noAccount}</span>,
    },
  ];

  const newButton = canManage ? (
    <Link to={NEW_EMPLOYEE_PATH} className={buttonClasses('primary')}>
      <PlusIcon />
      {t.newEmployee}
    </Link>
  ) : undefined;

  return (
    <>
      <PageHeader title={t.title} description={t.description} actions={newButton} />

      <search className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[2_1_16rem]">
          <Input
            label={t.searchLabel}
            type="search"
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => setParam('q', e.target.value)}
          />
        </div>
        <div className="min-w-0 flex-[1_1_11rem]">
          <Select
            label={t.roleFilter}
            placeholder={t.allRoles}
            options={(roles.data ?? []).map((r) => ({ value: r.id, label: r.name }))}
            value={roleId}
            onChange={(e) => setParam('rol', e.target.value)}
          />
        </div>
      </search>

      {employees.isPending || roles.isPending ? (
        <TableSkeleton />
      ) : employees.isError || roles.isError ? (
        <ErrorState
          onRetry={() => {
            void employees.refetch();
            void roles.refetch();
          }}
        />
      ) : employees.data.length === 0 ? (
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
        <Table caption={t.tableCaption} columns={columns} rows={rows} getRowKey={(e) => e.id} />
      )}
    </>
  );
}
