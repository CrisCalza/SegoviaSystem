import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useDataServices,
  type CreateSalespersonInput,
  type CreateSupplierBranchInput,
  type CreateSupplierInput,
  type SupplierPartInput,
  type UpdateSalespersonInput,
  type UpdateSupplierBranchInput,
  type UpdateSupplierInput,
} from '@/data';
import type { IsoDate } from '@/domain';
import { queryKeys } from '@/hooks/query-keys';

export function useSuppliers() {
  const { suppliers } = useDataServices();
  return useQuery({ queryKey: queryKeys.suppliersAll, queryFn: () => suppliers.list() });
}

export function useSupplier(id: string) {
  const { suppliers } = useDataServices();
  return useQuery({ queryKey: queryKeys.supplier(id), queryFn: () => suppliers.getById(id) });
}

export function useSupplierBranches() {
  const { suppliers } = useDataServices();
  return useQuery({
    queryKey: queryKeys.supplierBranches,
    queryFn: () => suppliers.listBranches(),
  });
}

export function useSalespeople() {
  const { suppliers } = useDataServices();
  return useQuery({ queryKey: queryKeys.salespeople, queryFn: () => suppliers.listSalespeople() });
}

export function useSalespersonAssignments() {
  const { suppliers } = useDataServices();
  return useQuery({
    queryKey: queryKeys.salespersonAssignments,
    queryFn: () => suppliers.listAssignments(),
  });
}

/** Every supplier-part row (filtered on screen by supplier or part). */
export function useSupplierParts() {
  const { suppliers } = useDataServices();
  return useQuery({
    queryKey: queryKeys.supplierParts,
    queryFn: () => suppliers.listSupplierParts(),
  });
}

function useInvalidateSuppliers() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.suppliers }),
      // Lowest list price in Ficha → Compatibles.
      queryClient.invalidateQueries({ queryKey: queryKeys.compatibleAll }),
    ]);
}

export function useCreateSupplier() {
  const { suppliers } = useDataServices();
  const onSuccess = useInvalidateSuppliers();
  return useMutation({
    mutationFn: (input: CreateSupplierInput) => suppliers.create(input),
    onSuccess,
  });
}

export function useUpdateSupplier() {
  const { suppliers } = useDataServices();
  const onSuccess = useInvalidateSuppliers();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateSupplierInput }) =>
      suppliers.update(id, input),
    onSuccess,
  });
}

export function useDeleteSupplier() {
  const { suppliers } = useDataServices();
  const onSuccess = useInvalidateSuppliers();
  return useMutation({ mutationFn: (id: string) => suppliers.remove(id), onSuccess });
}

export function useSaveBranch() {
  const { suppliers } = useDataServices();
  const onSuccess = useInvalidateSuppliers();
  return useMutation({
    mutationFn: (
      args:
        | { id: null; input: CreateSupplierBranchInput }
        | { id: string; input: UpdateSupplierBranchInput },
    ) =>
      args.id === null
        ? suppliers.createBranch(args.input)
        : suppliers.updateBranch(args.id, args.input),
    onSuccess,
  });
}

export function useCreateSalesperson() {
  const { suppliers } = useDataServices();
  const onSuccess = useInvalidateSuppliers();
  return useMutation({
    mutationFn: (input: CreateSalespersonInput) => suppliers.createSalesperson(input),
    onSuccess,
  });
}

export function useUpdateSalesperson() {
  const { suppliers } = useDataServices();
  const onSuccess = useInvalidateSuppliers();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateSalespersonInput }) =>
      suppliers.updateSalesperson(id, input),
    onSuccess,
  });
}

export function useMoveSalesperson() {
  const { suppliers } = useDataServices();
  const onSuccess = useInvalidateSuppliers();
  return useMutation({
    mutationFn: (args: { salespersonId: string; branchId: string; assignedFrom: IsoDate }) =>
      suppliers.moveSalesperson(args.salespersonId, args.branchId, args.assignedFrom),
    onSuccess,
  });
}

export function useSetSupplierPart() {
  const { suppliers } = useDataServices();
  const onSuccess = useInvalidateSuppliers();
  return useMutation({
    mutationFn: (input: SupplierPartInput) => suppliers.setSupplierPart(input),
    onSuccess,
  });
}

export function useRemoveSupplierPart() {
  const { suppliers } = useDataServices();
  const onSuccess = useInvalidateSuppliers();
  return useMutation({
    mutationFn: ({ supplierId, partId }: { supplierId: string; partId: string }) =>
      suppliers.removeSupplierPart(supplierId, partId),
    onSuccess,
  });
}
