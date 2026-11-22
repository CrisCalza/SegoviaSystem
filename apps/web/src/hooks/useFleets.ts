import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDataServices, type CreateFleetInput, type UpdateFleetInput } from '@/data';
import { queryKeys } from './query-keys';

export function useFleets() {
  const { fleets } = useDataServices();
  return useQuery({ queryKey: queryKeys.fleets, queryFn: () => fleets.list() });
}

export function useFleet(id: string) {
  const { fleets } = useDataServices();
  return useQuery({ queryKey: queryKeys.fleet(id), queryFn: () => fleets.getById(id) });
}

export function useCreateFleet() {
  const { fleets } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateFleetInput) => fleets.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.fleets }),
  });
}

export function useUpdateFleet() {
  const { fleets } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateFleetInput }) =>
      fleets.update(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.fleets }),
  });
}

export function useDeleteFleet() {
  const { fleets } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => fleets.remove(id),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
