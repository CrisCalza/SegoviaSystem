import {
  buttonClasses,
  DownloadIcon,
  ExternalIcon,
  LoadingSkeleton,
  Modal,
  Skeleton,
} from '@/components/ui';
import type { StoredFileRef } from '@/domain';
import { es } from '@/i18n/es';
import { formatFileSize } from '@/lib/format';
import { useObjectUrl, useStoredFile } from './api';
import { isPdfType } from './file-rules';

interface FilePreviewModalProps {
  /** File to preview; null closes the modal. */
  file: StoredFileRef | null;
  onClose: () => void;
}

/** Image or PDF preview with download. Full screen on mobile (Modal). */
export function FilePreviewModal({ file, onClose }: FilePreviewModalProps) {
  return (
    <Modal
      open={file !== null}
      onClose={onClose}
      title={file?.fileName ?? es.files.preview}
      description={file ? formatFileSize(file.sizeBytes) : undefined}
      size="lg"
    >
      {file && <PreviewBody file={file} />}
    </Modal>
  );
}

function PreviewBody({ file }: { file: StoredFileRef }) {
  const t = es.files;
  const blob = useStoredFile(file.id);
  const url = useObjectUrl(blob.data);

  if (blob.isPending) {
    return (
      <LoadingSkeleton>
        <Skeleton className="h-64 w-full" />
      </LoadingSkeleton>
    );
  }
  if (blob.isError || !blob.data || !url) {
    return (
      <p role="alert" className="rounded-control bg-danger-tint p-4 text-sm text-danger">
        {t.loadError}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {isPdfType(file.mimeType) ? (
        <object
          data={url}
          type="application/pdf"
          aria-label={t.previewOf(file.fileName)}
          className="h-[65dvh] w-full rounded-control border border-control-border bg-white"
        >
          <p className="p-4 text-sm text-muted">{t.pdfFallback}</p>
        </object>
      ) : (
        <img
          src={url}
          alt={t.previewOf(file.fileName)}
          className="max-h-[65dvh] w-full animate-zoom-in rounded-control border border-control-border bg-surface object-contain"
        />
      )}
      <div className="flex flex-wrap gap-3 max-sm:[&>*]:flex-1">
        <a href={url} download={file.fileName} className={buttonClasses('primary')}>
          <DownloadIcon />
          {t.download}
        </a>
        <a href={url} target="_blank" rel="noreferrer" className={buttonClasses('secondary')}>
          <ExternalIcon />
          {t.openInNewTab}
        </a>
      </div>
    </div>
  );
}
