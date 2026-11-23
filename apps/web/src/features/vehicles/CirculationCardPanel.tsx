import { useEffect, useId, useRef, useState } from 'react';
import {
  Button,
  ConfirmDialog,
  ExternalIcon,
  FileIcon,
  GlassPanel,
  ProgressBar,
  Spinner,
  TrashIcon,
  UploadIcon,
  useToast,
} from '@/components/ui';
import type { StoredFileRef, Vehicle } from '@/domain';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { formatFileSize } from '@/lib/format';
import { CardExpiryNotice } from './CardExpiryNotice';
import { useRemoveCirculationCard, useSetCirculationCard, useStoredFile } from './api';
import { CARD_FILE_ACCEPT, validateCardFile } from './schemas';

/**
 * Object URL for a blob, revoked when the blob changes or the component unmounts.
 * Creating the URL in the effect setup (not in render/useMemo) keeps it valid under StrictMode,
 * whose extra cleanup would otherwise revoke a URL that is still on screen.
 */
function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with the browser's object URL registry
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

export function CirculationCardPanel({ vehicle }: { vehicle: Vehicle }) {
  const t = es.circulationCard;
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const upload = useSetCirculationCard(vehicle.id);
  const remove = useRemoveCirculationCard(vehicle.id);
  const card = vehicle.circulationCard;
  const busy = upload.isPending || remove.isPending;

  function onFileChosen(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = ''; // allow choosing the same file again
    if (!file) return;
    const error = validateCardFile(file);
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

      <CardExpiryNotice expiresOn={vehicle.circulationCardExpiresOn} />

      {card ? <CardPreview file={card} plate={vehicle.plate} /> : <EmptyCard />}

      {upload.isPending && <ProgressBar value={upload.progress} label={t.uploading} />}

      {validationError && (
        <p role="alert" className="text-sm text-danger-text">
          {validationError}
        </p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={CARD_FILE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="card-file-input"
        onChange={(e) => onFileChosen(e.target.files?.[0])}
      />
      <div className="flex flex-wrap gap-3 [&>*]:flex-1">
        <Button
          variant={card ? 'secondary' : 'primary'}
          icon={<UploadIcon />}
          disabled={busy}
          loading={upload.isPending}
          onClick={() => inputRef.current?.click()}
        >
          {card ? t.replace : t.upload}
        </Button>
        {card && (
          <Button
            variant="danger"
            icon={<TrashIcon />}
            disabled={busy}
            onClick={() => setConfirmRemove(true)}
          >
            {t.remove}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted">{t.accepted}</p>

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

function EmptyCard() {
  return (
    <div className="flex aspect-[16/10] flex-col items-center justify-center gap-3 rounded-control border border-dashed border-control-border bg-field p-4 text-center text-sm text-muted">
      <FileIcon size={28} />
      {es.circulationCard.empty}
    </div>
  );
}

function CardPreview({ file, plate }: { file: StoredFileRef; plate: string }) {
  const t = es.circulationCard;
  const blob = useStoredFile(file.id);
  const url = useObjectUrl(blob.data);
  const isPdf = file.mimeType === 'application/pdf';

  if (blob.isPending) {
    return (
      <div className="flex aspect-[16/10] items-center justify-center rounded-control bg-field text-accent">
        <Spinner size={28} />
      </div>
    );
  }
  if (blob.isError || !blob.data || !url) {
    return (
      <p role="alert" className="rounded-control bg-danger/10 p-4 text-sm text-danger-text">
        {t.loadError}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {isPdf ? (
        <div className="flex items-center gap-3 rounded-control border border-control-border bg-field p-4">
          <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-danger/16 text-danger-text">
            <FileIcon size={24} />
          </span>
          <FileMeta file={file} />
        </div>
      ) : (
        <>
          <img
            src={url}
            alt={t.previewAlt(plate)}
            className="aspect-[16/10] w-full rounded-control border border-control-border bg-field object-contain"
          />
          <FileMeta file={file} />
        </>
      )}
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-touch items-center gap-2 self-start rounded-control text-sm font-medium text-accent underline-offset-4 hover:underline"
      >
        <ExternalIcon size={18} />
        {isPdf ? t.openPdf : t.openImage}
      </a>
    </div>
  );
}

function FileMeta({ file }: { file: StoredFileRef }) {
  return (
    <div className="min-w-0 text-sm">
      <p className="truncate font-medium" title={file.fileName}>
        {file.fileName}
      </p>
      <p className="text-muted">{formatFileSize(file.sizeBytes)}</p>
    </div>
  );
}
