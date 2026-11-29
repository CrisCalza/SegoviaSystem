import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  EmptyState,
  ErrorState,
  Select,
  Table,
  TableSkeleton,
  type TableColumn,
} from '@/components/ui';
import { useDataServices } from '@/data';
import type { AuditEntry } from '@/domain';
import { useUsers } from '@/features/users/api';
import { queryKeys } from '@/hooks/query-keys';
import { es } from '@/i18n/es';

/** Date and time in El Salvador, whatever the browser's zone. */
const WHEN = new Intl.DateTimeFormat('es-SV', {
  timeZone: 'America/El_Salvador',
  dateStyle: 'medium',
  timeStyle: 'short',
});

const TABLES = Object.keys(es.audit.tables) as Array<keyof typeof es.audit.tables>;

/** The changed fields of an entry, in one short line ("status: available → in_shop"). */
function summarize(entry: AuditEntry): string {
  const before = (entry.details.before ?? {}) as Record<string, unknown>;
  const after = (entry.details.after ?? {}) as Record<string, unknown>;
  if (entry.action !== 'update') return '';
  return Object.keys(after)
    .map((k) => `${k}: ${String(before[k] ?? '—')} → ${String(after[k] ?? '—')}`)
    .join(' · ');
}

/** /auditoria (audit.read): who changed what and when, newest first; filter by table in the URL. */
export function AuditPage() {
  const t = es.audit;
  const { audit } = useDataServices();
  const users = useUsers();
  const [params, setParams] = useSearchParams();
  const table = params.get('tabla') ?? '';
  const entries = useQuery({
    queryKey: [...queryKeys.audit, table],
    queryFn: () => audit.list(table ? { tableName: table } : {}),
  });
  const userName = (id: string | null) =>
    id ? (users.data?.find((u) => u.id === id)?.fullName ?? t.unknownUser) : t.system;
  const tableLabel = (name: string) =>
    (t.tables as Record<string, string | undefined>)[name] ?? name;

  const columns: TableColumn<AuditEntry>[] = [
    {
      key: 'when',
      header: t.columns.when,
      primary: true,
      render: (e) => WHEN.format(new Date(e.changedAt)),
    },
    { key: 'table', header: t.columns.table, render: (e) => tableLabel(e.tableName) },
    { key: 'action', header: t.columns.action, render: (e) => t.actions[e.action] },
    {
      key: 'who',
      header: t.columns.who,
      hideOnMobile: true,
      render: (e) => userName(e.changedBy),
    },
    {
      key: 'changes',
      header: t.columns.changes,
      hideOnMobile: true,
      render: (e) => <span className="break-all text-sm">{summarize(e)}</span>,
    },
  ];

  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <search className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[1_1_14rem] sm:max-w-sm">
          <Select
            label={t.tableFilter}
            placeholder={t.allTables}
            options={TABLES.map((name) => ({ value: name, label: t.tables[name] }))}
            value={table}
            onChange={(e) =>
              setParams(e.target.value ? { tabla: e.target.value } : {}, { replace: true })
            }
          />
        </div>
      </search>
      {entries.isPending ? (
        <TableSkeleton />
      ) : entries.isError ? (
        <ErrorState onRetry={() => void entries.refetch()} />
      ) : entries.data.length === 0 ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} />
      ) : (
        <Table caption={t.title} columns={columns} rows={entries.data} getRowKey={(e) => e.id} />
      )}
    </>
  );
}
