import { useQuery } from '@tanstack/react-query';
import { useDataServices } from '@/data';
import { queryKeys } from './query-keys';

// Mutations for maintenances are added with the maintenance screens (next task).
export function useMaintenancesByVehicle(vehicleId: string) {
  const { maintenances } = useDataServices();
  return useQuery({
    queryKey: queryKeys.maintenancesByVehicle(vehicleId),
    queryFn: () => maintenances.listByVehicle(vehicleId),
  });
}
