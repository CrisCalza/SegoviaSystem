import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { useDataServices } from '@/data';
import type { StoredFileRef } from '@/domain';
import { queryKeys } from '@/hooks/query-keys';

/** File contents for previews and downloads. Keyed by file id, so a replaced file is fetched fresh. */
export function useStoredFile(fileId: string | null) {
  const { files } = useDataServices();
  return useQuery({
    queryKey: queryKeys.file(fileId ?? 'none'),
    queryFn: () => (fileId ? files.get(fileId) : null),
    enabled: fileId !== null,
    // File ids are immutable: once loaded, the contents never change.
    staleTime: Infinity,
  });
}

/**
 * Signed URLs are valid for one hour (Supabase). The cache keeps one for 50 minutes, refreshes it
 * while it is on screen, and drops it 55 minutes after it stopped being used: never past the
 * signature. Demo object URLs live until the file is removed, so the same timings are safe.
 */
export const FILE_URL_STALE_MS = 50 * 60_000;
export const FILE_URL_GC_MS = 55 * 60_000;

/** A URL to show a stored file (img src, preview link), or null when it does not exist. */
export function useFileUrl(fileId: string | null) {
  const { files } = useDataServices();
  return useQuery({
    queryKey: queryKeys.fileUrl(fileId ?? 'none'),
    queryFn: () => (fileId ? files.getUrl(fileId) : null),
    enabled: fileId !== null,
    staleTime: FILE_URL_STALE_MS,
    gcTime: FILE_URL_GC_MS,
    refetchInterval: FILE_URL_STALE_MS,
  });
}

/**
 * Object URL for a blob, revoked when the blob changes or the component unmounts.
 * Creating the URL in the effect setup (not in render/useMemo) keeps it valid under StrictMode,
 * whose extra cleanup would otherwise revoke a URL that is still on screen.
 */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with the browser's object URL registry
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

/** Returns a function that downloads a stored file with its original name. */
export function useDownloadFile() {
  const { files } = useDataServices();
  const queryClient = useQueryClient();
  return useCallback(
    async (file: StoredFileRef) => {
      const blob = await queryClient.fetchQuery({
        queryKey: queryKeys.file(file.id),
        queryFn: () => files.get(file.id),
        staleTime: Infinity,
      });
      if (!blob) throw new Error(`File not found: ${file.id}`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.fileName;
      document.body.append(link);
      link.click();
      link.remove();
      // Give the browser time to start the download before releasing the URL.
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    },
    [files, queryClient],
  );
}
