import { useQuery } from '@tanstack/react-query';
import { useDataServices } from '@/data';
import { queryKeys } from './query-keys';

// Mutations for parts are added with the parts screens (next task).
export function usePartsByVehicle(vehicleId: string) {
  const { parts } = useDataServices();
  return useQuery({
    queryKey: queryKeys.partsByVehicle(vehicleId),
    queryFn: () => parts.listByVehicle(vehicleId),
  });
}
