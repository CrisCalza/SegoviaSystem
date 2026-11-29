import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useDataServices,
  type CreateDiagnosisInput,
  type CreateWorkItemInput,
  type CreateWorkOrderInput,
  type UpdateDiagnosisInput,
  type UpdateWorkItemInput,
  type UpdateWorkOrderInput,
} from '@/data';
import { queryKeys } from '@/hooks/query-keys';

export function useDiagnoses() {
  const { diagnoses } = useDataServices();
  return useQuery({ queryKey: queryKeys.diagnosesAll, queryFn: () => diagnoses.list() });
}
export function useDiagnosis(id: string) {
  const { diagnoses } = useDataServices();
  return useQuery({ queryKey: queryKeys.diagnosis(id), queryFn: () => diagnoses.getById(id) });
}
export function useDiagnosisItems() {
  const { diagnoses } = useDataServices();
  return useQuery({ queryKey: queryKeys.diagnosisItems, queryFn: () => diagnoses.listItems() });
}
export function useWorkOrders() {
  const { workOrders } = useDataServices();
  return useQuery({ queryKey: queryKeys.workOrdersAll, queryFn: () => workOrders.list() });
}
export function useWorkOrder(id: string) {
  const { workOrders } = useDataServices();
  return useQuery({ queryKey: queryKeys.workOrder(id), queryFn: () => workOrders.getById(id) });
}
export function useWorkOrderTotals() {
  const { workOrders } = useDataServices();
  return useQuery({ queryKey: queryKeys.workOrderTotals, queryFn: () => workOrders.listTotals() });
}
export function useWorkOrderItems() {
  const { workOrders } = useDataServices();
  return useQuery({ queryKey: queryKeys.workOrderItems, queryFn: () => workOrders.listItems() });
}
export function usePartHistory(vehicleId: string) {
  const { workOrders } = useDataServices();
  return useQuery({
    queryKey: queryKeys.partHistory(vehicleId),
    queryFn: () => workOrders.partHistory(vehicleId),
  });
}

/** Approving and closing touch purchases, stock, vehicles and maintenances too. */
function useInvalidateWorkshop() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [
        queryKeys.diagnoses,
        queryKeys.workOrders,
        queryKeys.purchases,
        queryKeys.inventory,
        queryKeys.vehicles,
        queryKeys.maintenances,
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}

export function useDiagnosisActions() {
  const { diagnoses } = useDataServices();
  const onSuccess = useInvalidateWorkshop();
  return {
    create: useMutation({
      mutationFn: (input: CreateDiagnosisInput) => diagnoses.create(input),
      onSuccess,
    }),
    update: useMutation({
      mutationFn: ({ id, input }: { id: string; input: UpdateDiagnosisInput }) =>
        diagnoses.update(id, input),
      onSuccess,
    }),
    reject: useMutation({
      mutationFn: ({ id, reason }: { id: string; reason: string }) => diagnoses.reject(id, reason),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: (id: string) => diagnoses.remove(id), onSuccess }),
    setItem: useMutation({
      mutationFn: (v: { diagnosisId: string; partId: string; quantity: number }) =>
        diagnoses.setItem(v.diagnosisId, v.partId, v.quantity),
      onSuccess,
    }),
    removeItem: useMutation({
      mutationFn: (v: { diagnosisId: string; partId: string }) =>
        diagnoses.removeItem(v.diagnosisId, v.partId),
      onSuccess,
    }),
    approve: useMutation({
      mutationFn: ({ id, mechanicId }: { id: string; mechanicId: string }) =>
        diagnoses.approve(id, mechanicId),
      onSuccess,
    }),
  };
}

export function useWorkOrderActions() {
  const { workOrders } = useDataServices();
  const onSuccess = useInvalidateWorkshop();
  return {
    create: useMutation({
      mutationFn: (input: CreateWorkOrderInput) => workOrders.create(input),
      onSuccess,
    }),
    update: useMutation({
      mutationFn: ({ id, input }: { id: string; input: UpdateWorkOrderInput }) =>
        workOrders.update(id, input),
      onSuccess,
    }),
    start: useMutation({ mutationFn: (id: string) => workOrders.start(id), onSuccess }),
    cancel: useMutation({
      mutationFn: ({ id, reason }: { id: string; reason: string }) => workOrders.cancel(id, reason),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: (id: string) => workOrders.remove(id), onSuccess }),
    close: useMutation({
      mutationFn: (v: { id: string; mileageKm: number; notes: string | null }) =>
        workOrders.close(v.id, v.mileageKm, v.notes),
      onSuccess,
    }),
    addItem: useMutation({
      mutationFn: (input: CreateWorkItemInput) => workOrders.addItem(input),
      onSuccess,
    }),
    updateItem: useMutation({
      mutationFn: ({ id, input }: { id: string; input: UpdateWorkItemInput }) =>
        workOrders.updateItem(id, input),
      onSuccess,
    }),
    removeItem: useMutation({ mutationFn: (id: string) => workOrders.removeItem(id), onSuccess }),
  };
}
