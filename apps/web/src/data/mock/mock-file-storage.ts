import { clear, createStore, del, get, set, type UseStore } from 'idb-keyval';
import type { StoredFileRef } from '@/domain';
import type { FileStorage, UploadFile, UploadOptions } from '../types';
import { newId, nowIso } from './mock-database';
import { resolveUploadType } from '../file-types';
import { RuleError } from '../errors';

export const MOCK_FILES_DB = 'segovia-mock-files';
const STORE_NAME = 'files';

/** What is persisted per file. Bytes are kept as an ArrayBuffer (portable across IndexedDB implementations). */
interface StoredFileRecord {
  ref: StoredFileRef;
  bytes: ArrayBuffer;
}

export interface MockFileStorageOptions {
  store?: UseStore;
  /** Number of chunks used to read the file, so progress is reported in steps. */
  chunks?: number;
  /** Artificial delay per chunk to make the progress bar visible in demo mode. */
  chunkDelayMs?: number;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Files (photos, PDFs) in IndexedDB via idb-keyval, so they survive reloads. */
export class MockFileStorage implements FileStorage {
  private readonly store: UseStore;
  private readonly chunks: number;
  private readonly chunkDelayMs: number;
  /** Object URLs handed out by getUrl, released when the file is removed. */
  private readonly urls = new Map<string, Promise<string | null>>();

  constructor(options: MockFileStorageOptions = {}) {
    this.store = options.store ?? createStore(MOCK_FILES_DB, STORE_NAME);
    this.chunks = Math.max(1, options.chunks ?? 10);
    this.chunkDelayMs = options.chunkDelayMs ?? 60;
  }

  async put(file: UploadFile, options: UploadOptions = {}): Promise<StoredFileRef> {
    const { onProgress } = options;
    // Same rule as the Supabase bucket (decision 201).
    const type = resolveUploadType(file);
    if (!type) throw new RuleError('invalid_file_type', file.type || file.name);
    const bytes = new Uint8Array(file.size);
    const chunkSize = Math.max(1, Math.ceil(file.size / this.chunks));

    onProgress?.(0);
    for (let offset = 0; offset < file.size; offset += chunkSize) {
      const end = Math.min(offset + chunkSize, file.size);
      const part = await file.slice(offset, end).arrayBuffer();
      bytes.set(new Uint8Array(part), offset);
      if (this.chunkDelayMs > 0) await wait(this.chunkDelayMs);
      // Reserve the last few percent for the write itself.
      onProgress?.((end / file.size) * 0.95);
    }

    const ref: StoredFileRef = {
      id: newId('file'),
      fileName: file.name,
      mimeType: type,
      sizeBytes: file.size,
      uploadedAt: nowIso(),
    };
    const record: StoredFileRecord = { ref, bytes: bytes.buffer };
    await set(ref.id, record, this.store);
    onProgress?.(1);
    return ref;
  }

  async get(id: string): Promise<Blob | null> {
    const record = await get<StoredFileRecord>(id, this.store);
    if (!record) return null;
    return new Blob([record.bytes], { type: record.ref.mimeType });
  }

  async getUrl(id: string): Promise<string | null> {
    let url = this.urls.get(id);
    if (!url) {
      url = this.get(id).then((blob) => (blob ? URL.createObjectURL(blob) : null));
      this.urls.set(id, url);
      // A missing file may be uploaded later under the same id only in tests: do not cache null.
      void url.then((value) => {
        if (value === null) this.urls.delete(id);
      });
    }
    return url;
  }

  async remove(id: string): Promise<void> {
    await del(id, this.store);
    await this.releaseUrl(id);
  }

  /** Deletes every stored file (used by the demo reset). */
  async clear(): Promise<void> {
    await clear(this.store);
    await Promise.all([...this.urls.keys()].map((id) => this.releaseUrl(id)));
  }

  private async releaseUrl(id: string): Promise<void> {
    const url = await this.urls.get(id);
    this.urls.delete(id);
    if (url) URL.revokeObjectURL(url);
  }
}
