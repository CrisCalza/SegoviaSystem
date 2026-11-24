import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDataServices, type SignInInput } from '@/data';
import { can, type Capability } from '@/domain';
import { queryKeys } from './query-keys';

export function useCurrentUser() {
  const { auth } = useDataServices();
  return useQuery({ queryKey: queryKeys.currentUser, queryFn: () => auth.getCurrentUser() });
}

export function useSignIn() {
  const { auth } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SignInInput) => auth.signIn(input),
    onSuccess: (user) => {
      // A different account may have been signed in before: drop its cached data.
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
      queryClient.setQueryData(queryKeys.currentUser, user);
    },
  });
}

export function useSignOut() {
  const { auth } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => auth.signOut(),
    onSuccess: () => {
      queryClient.setQueryData(queryKeys.currentUser, null);
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
    },
  });
}

/** True when the signed-in user's role has this capability (buttons and screens use it). */
export function useCan(capability: Capability): boolean {
  const { data: user } = useCurrentUser();
  return can(user, capability);
}
