import { createBrowserRouter, Navigate, useParams, type RouteObject } from 'react-router';
import { LoadingSkeleton, Skeleton } from '@/components/ui';
import { AppLayout } from '@/components/layout/AppLayout';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { RequireCapability } from '@/components/layout/RequireCapability';
import { FleetsPage } from '@/features/fleets/FleetsPage';
import { VehicleDetailPage } from '@/features/vehicles/VehicleDetailPage';
import { UsersPage } from '@/features/users/UsersPage';
import { VehiclesPage } from '@/features/vehicles/VehiclesPage';
import { HomePage } from '@/pages/HomePage';
import { LoginPage } from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { fleetVehiclesPath, USERS_PATH } from './paths';

// Dev-only style guide. The import() lives inside the DEV branch so the bundler drops it
// (and the whole chunk) from production builds.
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: '/diseno',
        lazy: async () => ({ Component: (await import('@/pages/design/DesignPage')).default }),
        hydrateFallbackElement: (
          <LoadingSkeleton className="m-10">
            <Skeleton className="h-10 w-64" />
          </LoadingSkeleton>
        ),
      },
    ]
  : [];

/** Old link shape /flotas/:fleetId → /flotas/:fleetId/vehiculos. */
function FleetRedirect() {
  const { fleetId = '' } = useParams();
  return <Navigate to={fleetVehiclesPath(fleetId)} replace />;
}

export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/login', element: <LoginPage /> },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { path: '/flotas', element: <FleetsPage /> },
      { path: '/flotas/:fleetId', element: <FleetRedirect /> },
      { path: '/flotas/:fleetId/vehiculos', element: <VehiclesPage /> },
      { path: '/vehiculos/:vehicleId', element: <VehicleDetailPage /> },
      {
        path: USERS_PATH,
        element: (
          <RequireCapability capability="users.manage">
            <UsersPage />
          </RequireCapability>
        ),
      },
    ],
  },
  ...devRoutes,
  { path: '*', element: <NotFoundPage /> },
]);
