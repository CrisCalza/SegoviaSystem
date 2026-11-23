import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  useDataServices,
  type CompleteMaintenanceInput,
  type CreateMaintenanceInput,
  type UpdateMaintenanceInput,
} from '@/data';
import type { Maintenance } from '@/domain';
import { queryKeys } from '@/hooks/query-keys';
import { nextOccurrenceDate } from './dates';

/** Every maintenance query (per vehicle and the fleet-wide scheduled list) starts with 'maintenances'. */
function invalidateMaintenances(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: queryKeys.maintenances });
}

export function useMaintenancesByVehicle(vehicleId: string) {
  const { maintenances } = useDataServices();
  return useQuery({
    queryKey: queryKeys.maintenancesByVehicle(vehicleId),
    queryFn: () => maintenances.listByVehicle(vehicleId),
  });
}

/** All scheduled maintenances (fleet cards, vehicle list column and filter). */
export function useScheduledMaintenances() {
  const { maintenances } = useDataServices();
  return useQuery({
    queryKey: queryKeys.maintenancesScheduled,
    queryFn: () => maintenances.listScheduled(),
  });
}

export function useCreateMaintenance() {
  const { maintenances } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateMaintenanceInput) => maintenances.create(input),
    onSuccess: () => invalidateMaintenances(queryClient),
  });
}

export function useUpdateMaintenance() {
  const { maintenances } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateMaintenanceInput }) =>
      maintenances.update(id, input),
    onSuccess: () => invalidateMaintenances(queryClient),
  });
}

/**
 * Marks as done. The next date comes from the recurrence rule (dates.ts); the repository creates
 * it and raises the odometer atomically. Vehicle queries are refreshed when the odometer moved.
 */
export function useCompleteMaintenance() {
  const { maintenances } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      maintenance,
      input,
    }: {
      maintenance: Maintenance;
      input: CompleteMaintenanceInput;
    }) =>
      maintenances.complete(maintenance.id, input, {
        nextScheduledOn: nextOccurrenceDate(maintenance, input.completedOn),
      }),
    onSuccess: (result) =>
      Promise.all([
        invalidateMaintenances(queryClient),
        result.odometer
          ? queryClient.invalidateQueries({ queryKey: queryKeys.vehicles })
          : undefined,
      ]),
  });
}

export function useCancelMaintenance() {
  const { maintenances } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => maintenances.cancel(id),
    onSuccess: () => invalidateMaintenances(queryClient),
  });
}

export function useDeleteMaintenance() {
  const { maintenances } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => maintenances.remove(id),
    onSuccess: () => invalidateMaintenances(queryClient),
  });
}
