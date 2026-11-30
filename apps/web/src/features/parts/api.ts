import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useDataServices,
  type AddCompatibilityBatchInput,
  type CreatePartInput,
  type UpdatePartInput,
  type UploadFile,
} from '@/data';
import type { PartCompatibility, PartFileKind } from '@/domain';
import { queryKeys } from '@/hooks/query-keys';

export function useParts() {
  const { parts } = useDataServices();
  return useQuery({ queryKey: queryKeys.partsAll, queryFn: () => parts.list() });
}

export function usePart(id: string) {
  const { parts } = useDataServices();
  return useQuery({ queryKey: queryKeys.part(id), queryFn: () => parts.getById(id) });
}

export function usePartFiles(partId: string) {
  const { parts } = useDataServices();
  return useQuery({
    queryKey: queryKeys.partFiles(partId),
    queryFn: () => parts.listFiles(partId),
  });
}

export function usePartCompatibility(partId: string) {
  const { parts } = useDataServices();
  return useQuery({
    queryKey: queryKeys.partCompatibility(partId),
    queryFn: () => parts.listCompatibility(partId),
  });
}

export function useAllPartCompatibility() {
  const { parts } = useDataServices();
  return useQuery({
    queryKey: queryKeys.partCompatibilityAll,
    queryFn: () => parts.listAllCompatibility(),
  });
}

function useInvalidateParts() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.parts }),
      // Catalog counts (models with compatible parts) and supplier lists show parts too.
      queryClient.invalidateQueries({ queryKey: queryKeys.catalogs }),
      queryClient.invalidateQueries({ queryKey: queryKeys.supplierParts }),
      queryClient.invalidateQueries({ queryKey: queryKeys.compatibleAll }),
    ]);
}

/** Ficha → Compatibles: compatible parts with stock and lowest list price. */
export function useCompatibleParts(vehicleId: string) {
  const { parts } = useDataServices();
  return useQuery({
    queryKey: queryKeys.compatibleForVehicle(vehicleId),
    queryFn: () => parts.listCompatibleForVehicle(vehicleId),
  });
}

export function useAddCompatibilityBatch() {
  const { parts } = useDataServices();
  const onSuccess = useInvalidateParts();
  return useMutation({
    mutationFn: (input: AddCompatibilityBatchInput) => parts.addCompatibilityBatch(input),
    onSuccess,
  });
}

export function useCreatePart() {
  const { parts } = useDataServices();
  const onSuccess = useInvalidateParts();
  return useMutation({ mutationFn: (input: CreatePartInput) => parts.create(input), onSuccess });
}

export function useUpdatePart() {
  const { parts } = useDataServices();
  const onSuccess = useInvalidateParts();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdatePartInput }) => parts.update(id, input),
    onSuccess,
  });
}

export function useDeletePart() {
  const { parts } = useDataServices();
  const queryClient = useQueryClient();
  const invalidate = useInvalidateParts();
  return useMutation({
    mutationFn: (id: string) => parts.remove(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.part(id) });
      return invalidate();
    },
  });
}

export function useAddPartFile(partId: string) {
  const { parts } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ file, kind }: { file: UploadFile; kind: PartFileKind }) =>
      parts.addFile(partId, file, kind),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.partFiles(partId) }),
  });
}

export function useSetPartFileKind(partId: string) {
  const { parts } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ fileId, kind }: { fileId: string; kind: PartFileKind }) =>
      parts.setFileKind(fileId, kind),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.partFiles(partId) }),
  });
}

export function useRemovePartFile(partId: string) {
  const { parts } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fileId: string) => parts.removeFile(fileId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.partFiles(partId) }),
  });
}

export function useSetCompatibility() {
  const { parts } = useDataServices();
  const onSuccess = useInvalidateParts();
  return useMutation({
    mutationFn: (input: PartCompatibility) => parts.setCompatibility(input),
    onSuccess,
  });
}

export function useRemoveCompatibility() {
  const { parts } = useDataServices();
  const onSuccess = useInvalidateParts();
  return useMutation({
    mutationFn: ({ partId, vehicleModelId }: { partId: string; vehicleModelId: string }) =>
      parts.removeCompatibility(partId, vehicleModelId),
    onSuccess,
  });
}
