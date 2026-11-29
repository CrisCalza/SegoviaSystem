import { describe, expect, it } from 'vitest';
import { validateImageFile, validateUploadFile } from '@/features/files/file-rules';
import { RuleError } from './errors';
import { resolveUploadType } from './file-types';
import { MockFileStorage } from './mock/mock-file-storage';
import type { DataClient } from './supabase/client';
import { SupabaseFileStorage } from './supabase/supabase-file-storage';

/**
 * The file type of an upload (decision 201). The 415 "mime type application/octet-stream is not
 * supported" in TSGDEV came from slice() dropping the type of the file: the same happens with a
 * browser File, so every upload in Supabase mode would have failed.
 */

const file = (name: string, type: string, bytes = 3) =>
  Object.assign(new Blob([new Uint8Array(bytes)], { type }), { name });

describe('resolveUploadType', () => {
  it('keeps an allowed type, normalized (case, parameters, jpg alias)', () => {
    expect(resolveUploadType({ name: 'a.png', type: 'image/png' })).toBe('image/png');
    expect(resolveUploadType({ name: 'a', type: 'IMAGE/PNG' })).toBe('image/png');
    expect(resolveUploadType({ name: 'a', type: 'application/pdf; charset=binary' })).toBe(
      'application/pdf',
    );
    expect(resolveUploadType({ name: 'a', type: 'image/jpg' })).toBe('image/jpeg');
  });

  it('falls back to the extension when the type is missing, generic or not allowed', () => {
    expect(resolveUploadType({ name: 'tarjeta.JPG', type: '' })).toBe('image/jpeg');
    expect(resolveUploadType({ name: 'ficha.pdf', type: 'application/octet-stream' })).toBe(
      'application/pdf',
    );
    expect(resolveUploadType({ name: 'foto.webp' })).toBe('image/webp');
  });

  it('is null when neither the type nor the extension is allowed', () => {
    expect(resolveUploadType({ name: 'datos.bin', type: 'application/octet-stream' })).toBeNull();
    expect(resolveUploadType({ name: 'sin-extension', type: '' })).toBeNull();
    expect(resolveUploadType({ name: 'nota.txt', type: 'text/plain' })).toBeNull();
  });
});

describe('the screens validate with the same rule', () => {
  it('accepts an untyped or upper-case file with a valid extension', () => {
    expect(validateUploadFile({ name: 'tarjeta.png', type: '', size: 10 })).toBeNull();
    expect(validateImageFile({ name: 'FOTO.JPEG', type: 'IMAGE/JPEG', size: 10 })).toBeNull();
  });

  it('refuses a file type the bucket does not allow, and a PDF as a truck photo', () => {
    expect(
      validateUploadFile({ name: 'datos.bin', type: 'application/octet-stream', size: 10 }),
    ).toBe('Tipo de archivo no permitido. Usa JPG, PNG, WEBP o PDF.');
    expect(validateImageFile({ name: 'ficha.pdf', type: 'application/pdf', size: 10 })).toBe(
      'Solo se permiten imágenes JPG, PNG o WEBP.',
    );
  });
});

describe('uploads keep the type on the body', () => {
  function fakeClient() {
    const uploads: Array<{ path: string; body: Blob; contentType: string | undefined }> = [];
    const client = {
      storage: {
        from: () => ({
          upload: async (path: string, body: Blob, opts: { contentType?: string }) => {
            uploads.push({ path, body, contentType: opts.contentType });
            return { data: { path }, error: null };
          },
        }),
      },
    } as unknown as DataClient;
    return { client, uploads };
  }

  it('Supabase: an untyped file goes up as image/png, body and header', async () => {
    const { client, uploads } = fakeClient();
    const storage = new SupabaseFileStorage(async () => client);
    const ref = await storage.upload('v/photos/x.png', file('foto.png', ''));
    expect(uploads[0]?.body.type).toBe('image/png');
    expect(uploads[0]?.contentType).toBe('image/png');
    expect(ref.mimeType).toBe('image/png');
  });

  it('Supabase: a type it does not allow fails before uploading, with the validation error', async () => {
    const { client, uploads } = fakeClient();
    const storage = new SupabaseFileStorage(async () => client);
    const error = await storage
      .upload('v/photos/x.bin', file('datos.bin', 'application/octet-stream'))
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RuleError);
    expect((error as RuleError).code).toBe('invalid_file_type');
    expect(uploads).toHaveLength(0);
  });

  it('demo layer: the same rule and the same error', async () => {
    const storage = new MockFileStorage({ chunkDelayMs: 0 });
    const error = await storage.put(file('datos.bin', '')).catch((e: unknown) => e);
    expect((error as RuleError).code).toBe('invalid_file_type');
  });
});
