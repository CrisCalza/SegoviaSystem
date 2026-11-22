import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDataServices, type CreateVehicleInput, type UpdateVehicleInput } from '@/data';
import { queryKeys } from './query-keys';

export function useVehiclesByFleet(fleetId: string) {
  const { vehicles } = useDataServices();
  return useQuery({
    queryKey: queryKeys.vehiclesByFleet(fleetId),
    queryFn: () => vehicles.listByFleet(fleetId),
  });
}

export function useVehicle(id: string) {
  const { vehicles } = useDataServices();
  return useQuery({ queryKey: queryKeys.vehicle(id), queryFn: () => vehicles.getById(id) });
}

export function useCreateVehicle() {
  const { vehicles } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateVehicleInput) => vehicles.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['vehicles'] }),
  });
}

export function useUpdateVehicle() {
  const { vehicles } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateVehicleInput }) =>
      vehicles.update(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['vehicles'] }),
  });
}

export function useDeleteVehicle() {
  const { vehicles } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => vehicles.remove(id),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
