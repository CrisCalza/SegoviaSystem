import { es } from '@/i18n/es';

/** Accepted uploads everywhere (circulation card, part attachments). */
export const ACCEPTED_FILE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;
/** For <input accept>: extensions help pickers that ignore MIME types. */
export const FILE_ACCEPT = '.jpg,.jpeg,.png,.webp,.pdf,' + ACCEPTED_FILE_TYPES.join(',');
export const MAX_FILE_MB = 10;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

export const isImageType = (mimeType: string) => mimeType.startsWith('image/');
export const isPdfType = (mimeType: string) => mimeType === 'application/pdf';

/** Validates a file before uploading. Returns a Spanish error message, or null when valid. */
export function validateUploadFile(file: { type: string; size: number }): string | null {
  const t = es.files;
  if (!(ACCEPTED_FILE_TYPES as readonly string[]).includes(file.type)) return t.invalidType;
  if (file.size === 0) return t.emptyFile;
  if (file.size > MAX_FILE_BYTES) return t.tooLarge(MAX_FILE_MB);
  return null;
}
