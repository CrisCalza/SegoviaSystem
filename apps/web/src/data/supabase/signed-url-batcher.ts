/** Signed URLs last one hour. The screen cache keeps them for less (features/files/api.ts). */
export const SIGNED_URL_TTL_SECONDS = 3600;

/** Signs a batch of paths: path → URL, or null when that object cannot be signed (missing). */
export type SignBatch = (paths: string[]) => Promise<Map<string, string | null>>;

interface Waiter {
  resolve: (url: string | null) => void;
  reject: (error: unknown) => void;
}

/**
 * Collects the URL requests made in the same tick (a list rendering its thumbnails) and signs
 * them with a single createSignedUrls call. Repeated paths share one entry. A failed batch
 * rejects every waiter of that batch; a missing object resolves to null (fallback image).
 */
export class SignedUrlBatcher {
  private pending = new Map<string, Waiter[]>();
  private scheduled = false;

  constructor(
    private readonly sign: SignBatch,
    private readonly maxBatch = 100,
  ) {}

  get(path: string): Promise<string | null> {
    return new Promise((resolve, reject) => {
      const waiters = this.pending.get(path);
      if (waiters) waiters.push({ resolve, reject });
      else this.pending.set(path, [{ resolve, reject }]);
      if (!this.scheduled) {
        this.scheduled = true;
        queueMicrotask(() => void this.flush());
      }
    });
  }

  private async flush(): Promise<void> {
    this.scheduled = false;
    const batch = this.pending;
    this.pending = new Map();
    const paths = [...batch.keys()];
    for (let i = 0; i < paths.length; i += this.maxBatch) {
      const chunk = paths.slice(i, i + this.maxBatch);
      try {
        const urls = await this.sign(chunk);
        for (const path of chunk) {
          for (const w of batch.get(path) ?? []) w.resolve(urls.get(path) ?? null);
        }
      } catch (error) {
        for (const path of chunk) for (const w of batch.get(path) ?? []) w.reject(error);
      }
    }
  }
}
