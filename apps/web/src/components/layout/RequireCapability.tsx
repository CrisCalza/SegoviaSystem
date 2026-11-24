import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { FLEETS_PATH } from '@/app/paths';
import { EmptyState } from '@/components/ui';
import type { Capability } from '@/domain';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';

/**
 * Screens that need a capability. Someone who types the address without it sees a clear
 * message instead of the screen (the data layer refuses the calls anyway).
 */
export function RequireCapability({
  capability,
  children,
}: {
  capability: Capability;
  children: ReactNode;
}) {
  const allowed = useCan(capability);
  if (allowed) return <>{children}</>;
  return (
    <EmptyState
      title={es.permissions.noAccessTitle}
      description={es.permissions.noAccessDescription}
      action={
        <Link
          to={FLEETS_PATH}
          className="inline-flex min-h-touch items-center text-primary underline underline-offset-4"
        >
          {es.permissions.backHome}
        </Link>
      }
    />
  );
}
