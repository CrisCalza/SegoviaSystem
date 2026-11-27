import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import {
  useDataServices,
  type CreatePartInput,
  type ProgressCallback,
  type UpdatePartInput,
  type UploadFile,
} from '@/data';
import type { AttachmentKind, PartAttachment } from '@/domain';
import { queryKeys } from '@/hooks/query-keys';

function invalidateParts(queryClient: QueryClient, vehicleId: string, partId?: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.partsByVehicle(vehicleId) }),
    partId
      ? queryClient.invalidateQueries({ queryKey: queryKeys.partAttachments(partId) })
      : undefined,
  ]);
}

/** Per-vehicle parts: demo mode only (Supabase mode waits for the phase B catalog). */
export function usePartsByVehicle(vehicleId: string) {
  const { parts, mode } = useDataServices();
  return useQuery({
    queryKey: queryKeys.partsByVehicle(vehicleId),
    queryFn: () => parts.listByVehicle(vehicleId),
    enabled: mode === 'mock',
  });
}

export function usePartAttachments(partId: string | null) {
  const { parts } = useDataServices();
  return useQuery({
    queryKey: queryKeys.partAttachments(partId ?? 'none'),
    queryFn: () => (partId ? parts.listAttachments(partId) : []),
    enabled: partId !== null,
  });
}

export function useCreatePart() {
  const { parts } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePartInput) => parts.create(input),
    onSuccess: (part) => invalidateParts(queryClient, part.vehicleId),
  });
}

export function useUpdatePart() {
  const { parts } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdatePartInput }) => parts.update(id, input),
    onSuccess: (part) => invalidateParts(queryClient, part.vehicleId),
  });
}

export function useDeletePart(vehicleId: string) {
  const { parts } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => parts.remove(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.partAttachments(id) });
      return invalidateParts(queryClient, vehicleId);
    },
  });
}

/**
 * Uploads one attachment. Not a mutation hook on purpose: the form uploads several files in
 * sequence, each with its own progress and error, and retries them individually.
 */
export function useUploadPartAttachment(vehicleId: string) {
  const { parts } = useDataServices();
  const queryClient = useQueryClient();
  return useCallback(
    async (
      partId: string,
      file: UploadFile,
      kind: AttachmentKind,
      onProgress: ProgressCallback,
    ) => {
      const attachment = await parts.addAttachment(partId, file, kind, { onProgress });
      // Show it as saved right away (the caller drops the pending row in the same tick),
      // then refresh counts in the background.
      queryClient.setQueryData<PartAttachment[]>(queryKeys.partAttachments(partId), (list) => [
        ...(list ?? []),
        attachment,
      ]);
      void invalidateParts(queryClient, vehicleId, partId);
      return attachment;
    },
    [parts, queryClient, vehicleId],
  );
}

export function useUpdatePartAttachment(vehicleId: string) {
  const { parts } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, kind }: { id: string; kind: AttachmentKind }) =>
      parts.updateAttachment(id, { kind }),
    onSuccess: (attachment) => invalidateParts(queryClient, vehicleId, attachment.partId),
  });
}

export function useRemovePartAttachment(vehicleId: string) {
  const { parts } = useDataServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string; partId: string }) => parts.removeAttachment(id),
    onSuccess: (_, { partId }) => invalidateParts(queryClient, vehicleId, partId),
  });
}
