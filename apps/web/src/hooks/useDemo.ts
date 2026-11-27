import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDataServices } from '@/data';
import { queryKeys } from './query-keys';

/** Where the data lives: 'mock' (demo data in the browser) or 'supabase'. */
export function useDataMode(): 'mock' | 'supabase' {
  return useDataServices().mode;
}

/** True only in mock mode (the implementation exposes demo controls). */
export function useIsDemoMode(): boolean {
  return useDataServices().demo !== undefined;
}

export function useResetDemoData() {
  const { demo } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!demo) throw new Error('Demo reset is only available in mock mode');
      await demo.reset();
    },
    // Refetch everything except the session: reset() keeps the user signed in.
    onSuccess: () =>
      queryClient.invalidateQueries({
        predicate: (q) => q.queryKey[0] !== queryKeys.currentUser[0],
      }),
  });
}

/** Sample vehicles loaded by seed.sql (Supabase mode, demo.delete). Null when not available. */
export function useSampleVehicleCount(enabled: boolean) {
  const { sampleVehicles } = useDataServices();
  return useQuery({
    queryKey: queryKeys.sampleVehicleCount,
    queryFn: () => (sampleVehicles ? sampleVehicles.count() : 0),
    enabled: enabled && sampleVehicles !== undefined,
  });
}

export function useDeleteSampleVehicles() {
  const { sampleVehicles } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!sampleVehicles) throw new Error('Sample vehicles are only available with Supabase');
      return sampleVehicles.removeAll();
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        predicate: (q) => q.queryKey[0] !== queryKeys.currentUser[0],
      }),
  });
}
