import { createBrowserRouter, type RouteObject } from 'react-router';
import { Spinner } from '@/components/ui';
import { AppLayout } from '@/components/layout/AppLayout';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { FleetDetailPage } from '@/pages/FleetDetailPage';
import { FleetSelectPage } from '@/pages/FleetSelectPage';
import { HomePage } from '@/pages/HomePage';
import { LoginPage } from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

// Dev-only style guide. The import() lives inside the DEV branch so the bundler drops it
// (and the whole chunk) from production builds.
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: '/diseno',
        lazy: async () => ({ Component: (await import('@/pages/design/DesignPage')).default }),
        hydrateFallbackElement: <Spinner className="m-10" />,
      },
    ]
  : [];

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
      { path: '/flotas', element: <FleetSelectPage /> },
      { path: '/flotas/:fleetId', element: <FleetDetailPage /> },
    ],
  },
  ...devRoutes,
  { path: '*', element: <NotFoundPage /> },
]);
