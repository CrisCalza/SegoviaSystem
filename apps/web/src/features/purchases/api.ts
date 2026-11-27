import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useDataServices,
  type CreatePurchaseItemInput,
  type CreatePurchaseOrderInput,
  type UpdatePurchaseItemInput,
  type UpdatePurchaseOrderInput,
  type UploadFile,
} from '@/data';
import type { IsoDate } from '@/domain';
import { queryKeys } from '@/hooks/query-keys';

export function usePurchaseOrders() {
  const { purchases } = useDataServices();
  return useQuery({ queryKey: queryKeys.purchasesAll, queryFn: () => purchases.list() });
}
export function usePurchaseOrder(id: string) {
  const { purchases } = useDataServices();
  return useQuery({ queryKey: queryKeys.purchase(id), queryFn: () => purchases.getById(id) });
}
export function usePurchaseTotals() {
  const { purchases } = useDataServices();
  return useQuery({ queryKey: queryKeys.purchaseTotals, queryFn: () => purchases.listTotals() });
}
export function usePurchaseItems() {
  const { purchases } = useDataServices();
  return useQuery({ queryKey: queryKeys.purchaseItems, queryFn: () => purchases.listItems() });
}
export function usePurchaseFiles(orderId: string) {
  const { purchases } = useDataServices();
  return useQuery({
    queryKey: queryKeys.purchaseFiles(orderId),
    queryFn: () => purchases.listFiles(orderId),
  });
}
export function useStock() {
  const { inventory } = useDataServices();
  return useQuery({ queryKey: queryKeys.stock, queryFn: () => inventory.listStock() });
}
export function useMovements(partId: string) {
  const { inventory } = useDataServices();
  return useQuery({
    queryKey: queryKeys.movements(partId),
    queryFn: () => inventory.listMovements(partId),
  });
}
export function useLastPrices() {
  const { inventory } = useDataServices();
  return useQuery({
    queryKey: queryKeys.lastPrices,
    queryFn: () => inventory.lastPurchasePrices(),
  });
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.purchases }),
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory }),
    ]);
}

/** Every purchase action in one hook: each one refreshes orders and stock. */
export function usePurchaseActions() {
  const { purchases, inventory } = useDataServices();
  const onSuccess = useInvalidate();
  return {
    create: useMutation({
      mutationFn: (input: CreatePurchaseOrderInput) => purchases.create(input),
      onSuccess,
    }),
    update: useMutation({
      mutationFn: ({ id, input }: { id: string; input: UpdatePurchaseOrderInput }) =>
        purchases.update(id, input),
      onSuccess,
    }),
    send: useMutation({
      mutationFn: ({ id, orderedOn }: { id: string; orderedOn: IsoDate }) =>
        purchases.send(id, orderedOn),
      onSuccess,
    }),
    receive: useMutation({
      mutationFn: (a: { id: string; invoiceNumber: string; invoiceDate: IsoDate | null }) =>
        purchases.receive(a.id, a.invoiceNumber, a.invoiceDate),
      onSuccess,
    }),
    cancel: useMutation({
      mutationFn: ({ id, reason }: { id: string; reason: string }) => purchases.cancel(id, reason),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: (id: string) => purchases.remove(id), onSuccess }),
    addItem: useMutation({
      mutationFn: (input: CreatePurchaseItemInput) => purchases.addItem(input),
      onSuccess,
    }),
    updateItem: useMutation({
      mutationFn: ({ id, input }: { id: string; input: UpdatePurchaseItemInput }) =>
        purchases.updateItem(id, input),
      onSuccess,
    }),
    removeItem: useMutation({ mutationFn: (id: string) => purchases.removeItem(id), onSuccess }),
    addFile: useMutation({
      mutationFn: (a: { orderId: string; file: UploadFile; kind: 'invoice' | 'other' }) =>
        purchases.addFile(a.orderId, a.file, a.kind),
      onSuccess,
    }),
    removeFile: useMutation({ mutationFn: (id: string) => purchases.removeFile(id), onSuccess }),
    adjust: useMutation({
      mutationFn: (a: { partId: string; delta: number; reason: string }) =>
        inventory.adjust(a.partId, a.delta, a.reason),
      onSuccess,
    }),
  };
}
