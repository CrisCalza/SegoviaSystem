import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDataServices } from '@/data';
import type { IsoDate } from '@/domain';
import { queryKeys } from '@/hooks/query-keys';

/** Every assignment of a vehicle, newest first. */
export function useVehicleDrivers(vehicleId: string) {
  const { vehicleDrivers } = useDataServices();
  return useQuery({
    queryKey: queryKeys.vehicleDriversByVehicle(vehicleId),
    queryFn: () => vehicleDrivers.listByVehicle(vehicleId),
  });
}

/** Current assignments of an employee (a driver may have several vehicles). */
export function useEmployeeCurrentVehicles(employeeId: string) {
  const { vehicleDrivers } = useDataServices();
  return useQuery({
    queryKey: queryKeys.vehicleDriversByEmployee(employeeId),
    queryFn: () => vehicleDrivers.listCurrentByEmployee(employeeId),
  });
}

function useInvalidateDrivers() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.vehicleDrivers });
}

export function useAssignDriver(vehicleId: string) {
  const { vehicleDrivers } = useDataServices();
  const onSuccess = useInvalidateDrivers();
  return useMutation({
    mutationFn: ({ employeeId, assignedFrom }: { employeeId: string; assignedFrom: IsoDate }) =>
      vehicleDrivers.assign(vehicleId, employeeId, assignedFrom),
    onSuccess,
  });
}

export function useEndDriverAssignment(vehicleId: string) {
  const { vehicleDrivers } = useDataServices();
  const onSuccess = useInvalidateDrivers();
  return useMutation({ mutationFn: () => vehicleDrivers.end(vehicleId), onSuccess });
}
