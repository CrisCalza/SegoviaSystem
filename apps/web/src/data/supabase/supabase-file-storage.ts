import type { StoredFileRef } from '@/domain';
import type { FileStorage, UploadFile, UploadOptions } from '../types';
import type { DataClient } from './client';
import { translateError } from './error-translator';
import { SIGNED_URL_TTL_SECONDS, SignedUrlBatcher } from './signed-url-batcher';
import { resolveUploadType } from '../file-types';
import { RuleError } from '../errors';

export const VEHICLE_FILES_BUCKET = 'vehicle-files';

/** Folder of each kind of vehicle file (the storage policies accept only these). */
export type VehicleFileFolder = 'circulation-card' | 'photos' | 'plate';

/**
 * A safe object name: the policy expects exactly {vehicle_id}/{folder}/{name}, so the name
 * cannot contain "/". Accents and spaces become plain characters; a uuid keeps it unique.
 */
export function objectName(fileName: string): string {
  const base = fileName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(-80);
  return `${crypto.randomUUID()}-${base || 'archivo'}`;
}

export function vehicleFilePath(
  vehicleId: string,
  folder: VehicleFileFolder,
  fileName: string,
): string {
  return `${vehicleId}/${folder}/${objectName(fileName)}`;
}

/**
 * Supabase Storage, private bucket "vehicle-files". The file id is the object path.
 *
 * Uploads: supabase-js gives no upload progress, so the contract is kept with a "subiendo"
 * state: onProgress(0) when it starts and onProgress(1) when it ends (decisions.md).
 *
 * Previews: signed URLs of one hour, requested in batches (SignedUrlBatcher).
 *
 * Deletions: replacing or deleting a row queues its old object in public.storage_deletions
 * (database triggers). After such a change the adapter drains its part of the queue: reads the
 * paths under the vehicle's folder, removes the objects, then deletes the queue rows (the policy
 * only lets a row go once its object is gone). Anything that fails stays queued for next time.
 */
export class SupabaseFileStorage implements FileStorage {
  private readonly urls: SignedUrlBatcher;

  constructor(private readonly getClient: () => Promise<DataClient>) {
    this.urls = new SignedUrlBatcher(async (paths) => {
      const client = await this.getClient();
      const { data, error } = await client.storage
        .from(VEHICLE_FILES_BUCKET)
        .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
      if (error) throw translateError(error);
      const urls = new Map<string, string | null>();
      for (const entry of data) {
        if (entry.path) urls.set(entry.path, entry.error ? null : entry.signedUrl);
      }
      return urls;
    });
  }

  /** Uploads to an explicit path (the repositories build it). Never overwrites. */
  async upload(
    path: string,
    file: UploadFile,
    options: UploadOptions = {},
  ): Promise<StoredFileRef> {
    // The bucket accepts four types only: decide it before uploading (decision 201).
    const type = resolveUploadType(file);
    if (!type) throw new RuleError('invalid_file_type', file.type || file.name);
    options.onProgress?.(0);
    const client = await this.getClient();
    // slice() without a type returns an untyped Blob, and supabase-js sends a Blob with its own
    // type (the contentType option is ignored for Blobs): the bucket then sees
    // application/octet-stream and answers 415. Keep the resolved type on the body.
    const body = file.slice(0, file.size, type);
    const { error } = await client.storage
      .from(VEHICLE_FILES_BUCKET)
      .upload(path, body, { contentType: type, upsert: false });
    if (error) throw translateError(error, { capability: 'files.upload' });
    options.onProgress?.(1);
    return {
      id: path,
      fileName: file.name,
      mimeType: type,
      sizeBytes: file.size,
      // A moment, not a calendar date.
      uploadedAt: new Date().toISOString(),
    };
  }

  /** Not used in Supabase mode: every upload needs its folder, so it goes through a repository. */
  async put(): Promise<StoredFileRef> {
    throw new Error('In Supabase mode, upload files through their repository method.');
  }

  async get(id: string): Promise<Blob | null> {
    const client = await this.getClient();
    const { data, error } = await client.storage.from(VEHICLE_FILES_BUCKET).download(id);
    if (error) {
      const translated = translateError(error);
      if (translated.name === 'NotFoundError') return null;
      throw translated;
    }
    return data;
  }

  async getUrl(id: string): Promise<string | null> {
    return this.urls.get(id);
  }

  async remove(id: string): Promise<void> {
    const client = await this.getClient();
    const { error } = await client.storage.from(VEHICLE_FILES_BUCKET).remove([id]);
    if (error) throw translateError(error, { capability: 'files.delete' });
  }

  /**
   * Undoes an upload whose row could not be recorded. Best effort: the policy
   * vehicle_files_delete_own_unreferenced lets the uploader do it for an hour; if it still fails
   * the object stays orphaned and is reported in the console (never shown to the user).
   */
  async removeUploaded(path: string): Promise<void> {
    try {
      await this.remove(path);
    } catch (error) {
      console.warn('No se pudo borrar el archivo subido sin registrar', path, error);
    }
  }

  /**
   * Drains the deletion queue under a folder prefix ("{vehicle_id}/"). Returns how many queue
   * rows were removed. Never throws: what fails stays queued and is retried next time.
   */
  async drainDeletions(prefix: string): Promise<number> {
    try {
      const client = await this.getClient();
      const queued = await client
        .from('storage_deletions')
        .select('id, storage_path')
        .like('storage_path', `${prefix.replace(/[%_]/g, '\\$&')}%`);
      if (queued.error || queued.data.length === 0) return 0;
      const removed = await client.storage
        .from(VEHICLE_FILES_BUCKET)
        .remove(queued.data.map((q) => q.storage_path));
      if (removed.error) return 0;
      const dequeued = await client
        .from('storage_deletions')
        .delete()
        .in(
          'id',
          queued.data.map((q) => q.id),
        )
        .select('id');
      return dequeued.data?.length ?? 0;
    } catch {
      return 0;
    }
  }
}
