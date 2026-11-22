import { useNavigate } from 'react-router';
import { Button, LogoutIcon, UserIcon } from '@/components/ui';
import { USER_ROLE_LABELS } from '@/domain';
import { useCurrentUser, useSignOut } from '@/hooks/useAuth';
import { es } from '@/i18n/es';

export function UserBlock() {
  const { data: user } = useCurrentUser();
  const signOut = useSignOut();
  const navigate = useNavigate();

  if (!user) return null;

  return (
    <div className="flex flex-col gap-3 border-t border-glass-border pt-4">
      <div className="flex items-center gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-white/8 text-muted">
          <UserIcon />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium" title={user.fullName}>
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
