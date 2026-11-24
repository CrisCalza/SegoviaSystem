import { useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { LoadingSkeleton, Skeleton } from '@/components/ui';
import { useDataServices } from '@/data';
import { useCurrentUser } from '@/hooks/useAuth';

/** Where the login screen sends the user back to, and why they are there. */
export interface LoginLocationState {
  from?: string;
  expired?: boolean;
}

/**
 * Protected routes (ACC-03): without a session (or with one that can no longer use the app)
 * the user goes to /login and comes back to the page they asked for. When the session ends on
 * its own (expired, closed in another tab), the cached data is dropped and the login says so.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { data: user, isPending } = useCurrentUser();
  const { auth } = useDataServices();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const here = `${location.pathname}${location.search}`;

  useEffect(
    () =>
      auth.onSessionEnd(() => {
        queryClient.clear();
        const state: LoginLocationState = { from: here, expired: true };
        navigate('/login', { replace: true, state });
      }),
    [auth, queryClient, navigate, here],
  );

  if (isPending) {
    return (
      <LoadingSkeleton className="grid min-h-dvh place-items-center">
        <Skeleton className="h-12 w-logo" />
      </LoadingSkeleton>
    );
  }
  if (!user) {
    const state: LoginLocationState = { from: here };
    return <Navigate to="/login" replace state={state} />;
  }
  return <>{children}</>;
}
