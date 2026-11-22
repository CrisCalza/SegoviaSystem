import { createContext, use, type ReactNode } from 'react';
import type { DataServices } from './types';

const DataServicesContext = createContext<DataServices | null>(null);

export function DataServicesProvider({
  services,
  children,
}: {
  services: DataServices;
  children: ReactNode;
}) {
  return <DataServicesContext value={services}>{children}</DataServicesContext>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDataServices(): DataServices {
  const services = use(DataServicesContext);
  if (!services) throw new Error('useDataServices must be used inside DataServicesProvider');
  return services;
}
