import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { RouterProvider } from 'react-router/dom';
import { ToastProvider } from '@/components/ui';
import { configProblems, createDataServices, DataServicesProvider } from '@/data';
import { ConfigErrorPage } from '@/pages/ConfigErrorPage';
import { router } from './router';

/** Checked once: Vite inlines the variables at build time. */
const CONFIG_PROBLEMS = configProblems(import.meta.env);

export function App() {
  if (CONFIG_PROBLEMS.length > 0) return <ConfigErrorPage problems={CONFIG_PROBLEMS} />;
  return <ConfiguredApp />;
}

function ConfiguredApp() {
  const [services] = useState(createDataServices);
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }),
  );

  return (
    <DataServicesProvider services={services}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>
    </DataServicesProvider>
  );
}
