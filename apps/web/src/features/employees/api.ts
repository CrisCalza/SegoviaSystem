import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDataServices, type CreateEmployeeInput, type UpdateEmployeeInput } from '@/data';
import { queryKeys } from '@/hooks/query-keys';

export function useEmployeeRoles() {
  const { employees } = useDataServices();
  return useQuery({ queryKey: queryKeys.employeeRoles, queryFn: () => employees.listRoles() });
}

export function useEmployees() {
  const { employees } = useDataServices();
  return useQuery({ queryKey: queryKeys.employeesAll, queryFn: () => employees.list() });
}

export function useEmployee(id: string) {
  const { employees } = useDataServices();
  return useQuery({ queryKey: queryKeys.employee(id), queryFn: () => employees.getById(id) });
}

function useInvalidateEmployees() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.employees });
}

export function useCreateEmployee() {
  const { employees } = useDataServices();
  const onSuccess = useInvalidateEmployees();
  return useMutation({
    mutationFn: (input: CreateEmployeeInput) => employees.create(input),
    onSuccess,
  });
}

export function useUpdateEmployee() {
  const { employees } = useDataServices();
  const onSuccess = useInvalidateEmployees();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateEmployeeInput }) =>
      employees.update(id, input),
    onSuccess,
  });
}

export function useDeleteEmployee() {
  const { employees } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => employees.remove(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.employee(id) });
      return queryClient.invalidateQueries({ queryKey: queryKeys.employees });
    },
  });
}

export function useLinkEmployeeAccount() {
  const { employees } = useDataServices();
  const onSuccess = useInvalidateEmployees();
  return useMutation({
    mutationFn: ({ id, profileId }: { id: string; profileId: string | null }) =>
      employees.linkAccount(id, profileId),
    onSuccess,
  });
}
