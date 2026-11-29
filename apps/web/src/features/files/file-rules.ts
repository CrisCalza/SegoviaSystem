import { resolveUploadType } from '@/data/file-types';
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
/** Truck photos and the plate image: images only. */
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,' + ACCEPTED_IMAGE_TYPES.join(',');
export const MAX_FILE_MB = 10;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

export const isImageType = (mimeType: string) => mimeType.startsWith('image/');
export const isPdfType = (mimeType: string) => mimeType === 'application/pdf';

/** Validates a file before uploading. Returns a Spanish error message, or null when valid. */
export function validateUploadFile(file: {
  type: string;
  size: number;
  name?: string;
}): string | null {
  return validateAgainst(file, ACCEPTED_FILE_TYPES, es.files.invalidType);
}

/** Same rules as validateUploadFile, but only JPG, PNG or WEBP images. */
export function validateImageFile(file: {
  type: string;
  size: number;
  name?: string;
}): string | null {
  return validateAgainst(file, ACCEPTED_IMAGE_TYPES, es.files.invalidImageType);
}

function validateAgainst(
  file: { type: string; size: number; name?: string },
  types: readonly string[],
  invalidTypeMessage: string,
): string | null {
  const t = es.files;
  // Same resolution as the upload (data/file-types.ts): empty, upper-case or generic types
  // fall back to the extension.
  const type = resolveUploadType(file);
  if (!type || !types.includes(type)) return invalidTypeMessage;
  if (file.size === 0) return t.emptyFile;
  if (file.size > MAX_FILE_BYTES) return t.tooLarge(MAX_FILE_MB);
  return null;
}
