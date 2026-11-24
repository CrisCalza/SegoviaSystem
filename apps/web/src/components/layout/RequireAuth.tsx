import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { LoadingSkeleton, Skeleton } from '@/components/ui';
import { useCurrentUser } from '@/hooks/useAuth';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { data: user, isPending } = useCurrentUser();
  const location = useLocation();

  if (isPending) {
    return (
      <LoadingSkeleton className="grid min-h-dvh place-items-center">
        <Skeleton className="h-12 w-logo" />
      </LoadingSkeleton>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}
