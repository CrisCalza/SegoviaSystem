import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDataServices } from '@/data';
import type { InternalRole } from '@/domain';
import { queryKeys } from '@/hooks/query-keys';

export function useUsers() {
  const { users } = useDataServices();
  return useQuery({ queryKey: queryKeys.users, queryFn: () => users.list() });
}

export function useAssignRole() {
  const { users } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: InternalRole }) =>
      users.assignRole(userId, role),
    // The signed-in user's own role may have changed: refresh it too.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.users }),
        queryClient.invalidateQueries({ queryKey: queryKeys.currentUser }),
      ]),
  });
}

export function useSetUserActive() {
  const { users } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, active }: { userId: string; active: boolean }) =>
      users.setActive(userId, active),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.users }),
        queryClient.invalidateQueries({ queryKey: queryKeys.currentUser }),
      ]),
  });
}
