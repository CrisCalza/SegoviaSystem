/**
 * The file types every upload accepts (the vehicle-files bucket allows exactly these four), and
 * how the type of a file is decided before uploading, the same in both data layers and in the
 * screens (decision 201). Browsers and pickers may give an empty type, an upper-case one or a
 * generic `application/octet-stream`: then the extension decides.
 */
export const ALLOWED_UPLOAD_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;
export type AllowedUploadType = (typeof ALLOWED_UPLOAD_TYPES)[number];

const BY_EXTENSION: Readonly<Record<string, AllowedUploadType>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

const ALIASES: Readonly<Record<string, AllowedUploadType>> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
};

const isAllowed = (type: string): type is AllowedUploadType =>
  (ALLOWED_UPLOAD_TYPES as readonly string[]).includes(type);

/**
 * The type to upload the file with: its declared type, normalized (lower case, without
 * parameters, known aliases), when it is one of the four; otherwise the type of its extension;
 * null when neither is allowed.
 */
export function resolveUploadType(file: {
  name?: string;
  type?: string;
}): AllowedUploadType | null {
  const declared = (file.type ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  const normalized = ALIASES[declared] ?? declared;
  if (isAllowed(normalized)) return normalized;
  const extension = /\.([a-z0-9]+)$/i.exec(file.name ?? '')?.[1]?.toLowerCase() ?? '';
  return BY_EXTENSION[extension] ?? null;
}
