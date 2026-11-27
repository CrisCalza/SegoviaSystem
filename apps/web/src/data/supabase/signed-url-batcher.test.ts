import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { FILE_URL_GC_MS, FILE_URL_STALE_MS } from '@/features/files/api';
import { SIGNED_URL_TTL_SECONDS, SignedUrlBatcher } from './signed-url-batcher';
import { SupabaseFileStorage } from './supabase-file-storage';
import type { DataClient } from './client';

describe('SignedUrlBatcher', () => {
  it('signs every request of the same tick in one call, without repeating paths', async () => {
    const sign = vi.fn(async (paths: string[]) => new Map(paths.map((p) => [p, `signed:${p}`])));
    const batcher = new SignedUrlBatcher(sign);
    const urls = await Promise.all([batcher.get('a'), batcher.get('b'), batcher.get('a')]);
    expect(urls).toEqual(['signed:a', 'signed:b', 'signed:a']);
    expect(sign).toHaveBeenCalledTimes(1);
    expect(sign).toHaveBeenCalledWith(['a', 'b']);
  });

  it('a later tick makes a new batch', async () => {
    const sign = vi.fn(async (paths: string[]) => new Map(paths.map((p) => [p, p])));
    const batcher = new SignedUrlBatcher(sign);
    await batcher.get('a');
    await batcher.get('b');
    expect(sign).toHaveBeenCalledTimes(2);
  });

  it('splits big lists into batches of the maximum size', async () => {
    const sign = vi.fn(async (paths: string[]) => new Map(paths.map((p) => [p, p])));
    const batcher = new SignedUrlBatcher(sign, 2);
    await Promise.all(['a', 'b', 'c', 'd', 'e'].map((p) => batcher.get(p)));
    expect(sign.mock.calls.map(([paths]) => paths)).toEqual([['a', 'b'], ['c', 'd'], ['e']]);
  });

  it('a missing object resolves to null (fallback image), a failed batch rejects', async () => {
    const batcher = new SignedUrlBatcher(async () => new Map([['a', null]]));
    await expect(batcher.get('a')).resolves.toBeNull();
    await expect(batcher.get('not-returned')).resolves.toBeNull();
    const failing = new SignedUrlBatcher(async () => {
      throw new Error('network');
    });
    await expect(failing.get('a')).rejects.toThrow('network');
  });
});

describe('signed URL cache', () => {
  it('the screen keeps a URL for less time than its signature lasts', () => {
    expect(SIGNED_URL_TTL_SECONDS).toBe(3600);
    expect(FILE_URL_STALE_MS).toBeLessThan(SIGNED_URL_TTL_SECONDS * 1000);
    expect(FILE_URL_GC_MS).toBeLessThan(SIGNED_URL_TTL_SECONDS * 1000);
    expect(FILE_URL_STALE_MS).toBeLessThanOrEqual(FILE_URL_GC_MS);
  });

  it('SupabaseFileStorage asks createSignedUrls once per batch, for one hour', async () => {
    const createSignedUrls = vi.fn(async (paths: string[], expiresIn: number) => ({
      data: paths.map((path) => ({
        path,
        signedUrl: `https://cdn.test/${path}?ttl=${expiresIn}`,
        error: path.endsWith('missing.png') ? 'Object not found' : null,
      })),
      error: null,
    }));
    const client = {
      storage: { from: () => ({ createSignedUrls }) },
    } as unknown as DataClient;
    const storage = new SupabaseFileStorage(async () => client);
    const queryClient = new QueryClient();
    const fetchUrl = (id: string) =>
      queryClient.fetchQuery({
        queryKey: ['file-url', id],
        queryFn: () => storage.getUrl(id),
        staleTime: FILE_URL_STALE_MS,
      });

    const [a, b, missing] = await Promise.all([
      fetchUrl('v/photos/a.png'),
      fetchUrl('v/photos/b.png'),
      fetchUrl('v/photos/missing.png'),
    ]);
    expect(a).toBe('https://cdn.test/v/photos/a.png?ttl=3600');
    expect(b).toBe('https://cdn.test/v/photos/b.png?ttl=3600');
    expect(missing).toBeNull();
    expect(createSignedUrls).toHaveBeenCalledTimes(1);

    // Cached: asking again within the stale time does not sign again.
    await fetchUrl('v/photos/a.png');
    expect(createSignedUrls).toHaveBeenCalledTimes(1);
  });
});
