import type { AttachmentKind } from '@/domain';
import { isPdfType } from '@/features/files/file-rules';

/** A file chosen in the form that is not stored yet. */
export interface PendingUpload {
  key: string;
  file: File;
  kind: AttachmentKind;
  status: 'pending' | 'uploading' | 'error';
  /** 0–1 while uploading. */
  progress: number;
  error: string | null;
}

/** Suggested kind: PDFs are usually invoices, images are photos. */
export function defaultKindFor(file: { type: string }): AttachmentKind {
  return isPdfType(file.type) ? 'invoice' : 'photo';
}

export function newPendingUpload(file: File): PendingUpload {
  return {
    key: crypto.randomUUID(),
    file,
    kind: defaultKindFor(file),
    status: 'pending',
    progress: 0,
    error: null,
  };
}
