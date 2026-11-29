import { useQuery } from '@tanstack/react-query';
import { useDataServices } from '@/data';
import { queryKeys } from '@/hooks/query-keys';

export function useMaintenanceTypeParts(maintenanceTypeId?: string) {
  const { maintenanceTypeParts } = useDataServices();
  return useQuery({
    queryKey: [...queryKeys.maintenanceTypeParts, maintenanceTypeId ?? 'all'],
    queryFn: () => maintenanceTypeParts.list(maintenanceTypeId),
  });
}
