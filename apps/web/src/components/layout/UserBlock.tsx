import { useNavigate } from 'react-router';
import { Avatar, Button, LogoutIcon } from '@/components/ui';
import { USER_ROLE_LABELS } from '@/domain';
import { useCurrentUser, useSignOut } from '@/hooks/useAuth';
import { es } from '@/i18n/es';

/** User card at the bottom of the sidebar / drawer: initials, name, role and "Cerrar sesión". */
export function UserBlock() {
  const { data: user } = useCurrentUser();
  const signOut = useSignOut();
  const navigate = useNavigate();

  if (!user) return null;

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-canvas p-3">
      <div className="flex items-center gap-3">
        <Avatar name={user.fullName} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" title={user.fullName}>
            {user.fullName}
          </p>
          <p className="truncate text-xs text-muted">{USER_ROLE_LABELS[user.role]}</p>
        </div>
      </div>
      <Button
        variant="secondary"
        size="sm"
        fullWidth
        icon={<LogoutIcon size={18} />}
        loading={signOut.isPending}
        onClick={() => signOut.mutate(undefined, { onSuccess: () => navigate('/login') })}
      >
        {es.nav.signOut}
      </Button>
    </div>
  );
}
