import { useId, useState } from 'react';
import {
  Button,
  ConfirmDialog,
  EyeIcon,
  GlassPanel,
  ImageIcon,
  ProgressBar,
  TrashIcon,
  useToast,
} from '@/components/ui';
import type { Vehicle } from '@/domain';
import { FilePreviewModal } from '@/features/files/FilePreviewModal';
import { validateImageFile } from '@/features/files/file-rules';
import { ImagePickerButtons } from '@/features/files/ImagePickerButtons';
import { StoredImage } from '@/features/files/StoredImage';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { formatFileSize } from '@/lib/format';
import { useRemovePlateImage, useSetPlateImage } from './api';

/** One photo of the license plate: upload, enlarged view, replace and delete. */
export function PlateImagePanel({ vehicle }: { vehicle: Vehicle }) {
  const t = es.plateImage;
  const toast = useToast();
  const titleId = useId();
  const [validationError, setValidationError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const upload = useSetPlateImage(vehicle.id);
  const remove = useRemovePlateImage(vehicle.id);
  const image = vehicle.plateImage;
  const busy = upload.isPending || remove.isPending;

  function onFiles([file]: File[]) {
    if (!file) return;
    const error = validateImageFile(file);
    setValidationError(error);
    if (error) return;
    upload.mutate(file, {
      onSuccess: () => toast.show(t.uploaded, 'success'),
      onError: (e) => toast.show(errorMessage(e), 'error'),
    });
  }

  return (
    <GlassPanel as="section" aria-labelledby={titleId} className="flex flex-col gap-4">
      <div>
        <h2 id={titleId} className="text-xl">
          {t.title}
        </h2>
        <p className="mt-1 text-sm text-muted">{t.description}</p>
      </div>

      {image ? (
        <div className="flex flex-col gap-3">
          {/* Mouse/touch shortcut; keyboard and screen readers use the "Ver ampliada" button. */}
          <button
            type="button"
            onClick={() => setPreviewing(true)}
            tabIndex={-1}
            aria-hidden="true"
            className="block overflow-hidden rounded-control border border-control-border bg-field"
          >
            <StoredImage
              fileId={image.id}
              alt={t.alt(vehicle.plate)}
              className="aspect-[2/1] w-full object-contain"
              fallback={
                <p role="alert" className="p-4 text-sm text-danger-text">
                  {es.files.loadError}
                </p>
              }
            />
          </button>
          <div className="min-w-0 text-sm">
            <p className="truncate font-medium" title={image.fileName}>
              {image.fileName}
            </p>
            <p className="text-muted">{formatFileSize(image.sizeBytes)}</p>
          </div>
        </div>
      ) : (
        <div className="flex aspect-[2/1] flex-col items-center justify-center gap-3 rounded-control border border-dashed border-control-border bg-field p-4 text-center text-sm text-muted">
          <ImageIcon size={28} />
          {t.empty}
        </div>
      )}

      {upload.isPending && <ProgressBar value={upload.progress} label={es.files.uploading} />}

      {validationError && (
        <p role="alert" className="text-sm text-danger-text">
          {validationError}
        </p>
      )}

      <ImagePickerButtons
        label={image ? t.replace : t.upload}
        variant={image ? 'secondary' : 'primary'}
        disabled={busy}
        loading={upload.isPending}
        onFiles={onFiles}
        testId="plate-image"
      />
      {image && (
        <div className="flex flex-wrap gap-3 [&>*]:flex-1">
          <Button
            variant="secondary"
            icon={<EyeIcon />}
            disabled={busy}
            onClick={() => setPreviewing(true)}
          >
            {t.view}
          </Button>
          <Button
            variant="danger"
            icon={<TrashIcon />}
            disabled={busy}
            onClick={() => setConfirmRemove(true)}
          >
            {t.remove}
          </Button>
        </div>
      )}
      <p className="text-xs text-muted">{es.files.acceptedImages}</p>

      <FilePreviewModal file={previewing ? image : null} onClose={() => setPreviewing(false)} />
      <ConfirmDialog
        open={confirmRemove}
        title={t.removeTitle}
        message={t.removeMessage}
        confirmLabel={es.common.delete}
        destructive
        loading={remove.isPending}
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() =>
          remove.mutate(undefined, {
            onSuccess: () => {
              setConfirmRemove(false);
              toast.show(t.removed, 'success');
            },
            onError: (e) => toast.show(errorMessage(e), 'error'),
          })
        }
      />
    </GlassPanel>
  );
}
