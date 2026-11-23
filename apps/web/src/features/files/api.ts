import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useDataServices } from '@/data';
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
