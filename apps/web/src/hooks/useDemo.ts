import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useDataServices } from '@/data';
import { queryKeys } from './query-keys';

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
