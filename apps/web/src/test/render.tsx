import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { ToastProvider } from '@/components/ui';
import { DataServicesProvider, type DataServices } from '@/data';
import { testServices } from '@/data/mock/test-utils';

interface Options {
  services?: DataServices;
  /** Initial URL. */
  route?: string;
  /** Route pattern for `ui` (e.g. "/flotas/:fleetId/vehiculos"). */
  path?: string;
  /** Extra routes, e.g. navigation targets. */
  routes?: RouteObject[];
  /** Child routes of `ui` (for layouts with an <Outlet>). */
  children?: RouteObject[];
}

/** Renders with the real providers over an isolated mock data layer (fresh localStorage + IndexedDB). */
export function renderWithProviders(ui: ReactElement, options: Options = {}) {
  const services = options.services ?? testServices().services;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: options.path ?? '/', element: ui, children: options.children },
      ...(options.routes ?? []),
      { path: '*', element: <p>Otra ruta</p> },
    ],
    { initialEntries: [options.route ?? '/'] },
  );
  const result = render(
    <DataServicesProvider services={services}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>
    </DataServicesProvider>,
  );
  return { ...result, services, router, queryClient };
}
