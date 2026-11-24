import { useId, useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Badge,
  Button,
  ChevronDownIcon,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Table,
  TableSkeleton,
  useToast,
  type TableColumn,
} from '@/components/ui';
import { controlClasses } from '@/components/ui/control-classes';
import { INTERNAL_ROLES, USER_ROLE_LABELS, type InternalRole, type ManagedUser } from '@/domain';
import { useCurrentUser } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/error-message';
import { useAssignRole, useSetUserActive, useUsers } from './api';

type Pending =
  | { kind: 'role'; user: ManagedUser; role: InternalRole }
  | { kind: 'active'; user: ManagedUser; active: boolean }
  | null;

const isInternal = (role: string): role is InternalRole =>
  (INTERNAL_ROLES as readonly string[]).includes(role);

/**
 * Usuarios (Admin only, users.manage): every account with its email, role and state. The
 * Admin assigns one of the three internal roles and activates or deactivates accounts, always
 * after a confirmation; the protections (never without an active Admin) come back as messages.
 */
export function UsersPage() {
  const t = es.users;
  const users = useUsers();
  const { data: me } = useCurrentUser();
  const assignRole = useAssignRole();
  const setActive = useSetUserActive();
  const toast = useToast();
  const [pending, setPending] = useState<Pending>(null);

  const columns: TableColumn<ManagedUser>[] = [
    {
      key: 'name',
      header: t.name,
      primary: true,
      render: (u) => (
        <span className="font-medium">
          {u.fullName}
          {u.id === me?.id && <span className="ml-1 font-normal text-muted">{t.you}</span>}
        </span>
      ),
    },
    {
      key: 'email',
      header: t.email,
      render: (u) => <span className="break-all">{u.email}</span>,
    },
    {
      key: 'role',
      header: t.role,
      render: (u) => (
        <RoleSelect
          user={u}
          disabled={assignRole.isPending}
          onChange={(role) => setPending({ kind: 'role', user: u, role })}
        />
      ),
    },
    {
      key: 'status',
      header: t.status,
      render: (u) =>
        u.isActive ? (
          <Badge tone="primary">{t.active}</Badge>
        ) : (
          <Badge tone="neutral">{t.inactive}</Badge>
        ),
    },
  ];

  function confirm() {
    if (!pending) return;
    const name = pending.user.fullName;
    const done = (message: string) => {
      setPending(null);
      toast.show(message, 'success');
    };
    const failed = (error: unknown) => {
      setPending(null);
      toast.show(errorMessage(error), 'error');
    };
    if (pending.kind === 'role') {
      const role = pending.role;
      assignRole.mutate(
        { userId: pending.user.id, role },
        { onSuccess: () => done(t.roleChanged(name, USER_ROLE_LABELS[role])), onError: failed },
      );
    } else {
      const active = pending.active;
      setActive.mutate(
        { userId: pending.user.id, active },
        {
          onSuccess: () => done(active ? t.activated(name) : t.deactivated(name)),
          onError: failed,
        },
      );
    }
  }

  const dialog =
    pending?.kind === 'role'
      ? {
          title: t.roleTitle,
          message: t.roleMessage(pending.user.fullName, USER_ROLE_LABELS[pending.role]),
          confirmLabel: t.roleConfirm,
          destructive: false,
        }
      : pending?.kind === 'active'
        ? {
            title: pending.active ? t.activateTitle : t.deactivateTitle,
            message: pending.active
              ? t.activateMessage(pending.user.fullName)
              : t.deactivateMessage(pending.user.fullName),
            confirmLabel: pending.active ? t.activate : t.deactivate,
            destructive: !pending.active,
          }
        : null;

  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      {users.isPending ? (
        <TableSkeleton rows={5} />
      ) : users.isError ? (
        <ErrorState onRetry={() => users.refetch()} />
      ) : users.data.length === 0 ? (
        <EmptyState title={t.emptyTitle} />
      ) : (
        <>
          <Table
            caption={t.tableCaption}
            columns={columns}
            rows={users.data}
            getRowKey={(u) => u.id}
            actions={(u) => (
              <Button
                variant={u.isActive ? 'danger-outline' : 'secondary'}
                size="sm"
                aria-label={
                  u.isActive ? t.deactivateNamed(u.fullName) : t.activateNamed(u.fullName)
                }
                disabled={setActive.isPending}
                onClick={() => setPending({ kind: 'active', user: u, active: !u.isActive })}
              >
                {u.isActive ? t.deactivate : t.activate}
              </Button>
            )}
          />
          <p className="mt-3 text-sm text-muted">{t.reservedHint}</p>
        </>
      )}

      <ConfirmDialog
        open={pending !== null}
        title={dialog?.title ?? ''}
        message={dialog?.message ?? ''}
        confirmLabel={dialog?.confirmLabel}
        destructive={dialog?.destructive}
        loading={assignRole.isPending || setActive.isPending}
        onCancel={() => setPending(null)}
        onConfirm={confirm}
      />
    </>
  );
}

/** Role picker of one row: the three internal roles; a reserved role shows as "Sin rol asignado". */
function RoleSelect({
  user,
  disabled,
  onChange,
}: {
  user: ManagedUser;
  disabled: boolean;
  onChange: (role: InternalRole) => void;
}) {
  const id = useId();
  const t = es.users;
  return (
    <div className="relative min-w-40">
      <label htmlFor={id} className="sr-only">
        {t.roleOf(user.fullName)}
      </label>
      <select
        id={id}
        value={isInternal(user.role) ? user.role : ''}
        disabled={disabled}
        onChange={(e) => {
          if (isInternal(e.target.value)) onChange(e.target.value);
        }}
        className={cn(controlClasses, 'h-touch appearance-none pr-10 text-sm')}
      >
        {!isInternal(user.role) && (
          <option value="" disabled>
            {`${t.noRole} (${USER_ROLE_LABELS[user.role]})`}
          </option>
        )}
        {INTERNAL_ROLES.map((role) => (
          <option key={role} value={role}>
            {USER_ROLE_LABELS[role]}
          </option>
        ))}
      </select>
      <ChevronDownIcon
        size={18}
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
      />
    </div>
  );
}
