import { useId, useRef, useState, type ReactNode } from 'react';
import {
  Badge,
  Button,
  buttonClasses,
  ConfirmDialog,
  EyeIcon,
  FileIcon,
  Card,
  ProgressBar,
  LoadingSkeleton,
  Skeleton,
  TrashIcon,
  UploadIcon,
  useToast,
} from '@/components/ui';
import { daysUntil, getDueState, type IsoDate, type StoredFileRef, type Vehicle } from '@/domain';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/error-message';
import { formatFileSize } from '@/lib/format';
import { CardExpiryNotice } from './CardExpiryNotice';
import { useObjectUrl, useStoredFile } from '@/features/files/api';
import { FILE_ACCEPT, isPdfType, validateUploadFile } from '@/features/files/file-rules';
import { useRemoveCirculationCard, useSetCirculationCard } from './api';

/** Circulation card (v2): icon, "Vence en N días" label, the file and "Ver" / "Reemplazar". */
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
  // Replacing is editing (files.upload); removing is deleting (files.delete).
  const canRemove = useCan('files.delete');

  function onFileChosen(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = ''; // allow choosing the same file again
    if (!file) return;
    const error = validateUploadFile(file);
    setValidationError(error);
    if (error) return;
    upload.mutate(file, {
      onSuccess: () => toast.show(t.uploaded, 'success'),
      onError: (e) => toast.show(errorMessage(e), 'error'),
    });
  }

  const replaceButton = (
    <Button
      variant={card ? 'secondary' : 'primary'}
      icon={<UploadIcon />}
      disabled={busy}
      loading={upload.isPending}
      onClick={() => inputRef.current?.click()}
    >
      {card ? t.replace : t.upload}
    </Button>
  );

  return (
    <Card as="section" aria-labelledby={titleId} className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary">
          <FileIcon size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 id={titleId} className="text-section">
              {t.title}
            </h2>
            <CardExpiryBadge expiresOn={vehicle.circulationCardExpiresOn} />
          </div>
          <p className="mt-1 text-sm text-muted">{t.description}</p>
        </div>
      </div>

      <CardExpiryNotice expiresOn={vehicle.circulationCardExpiresOn} />

      <input
        ref={inputRef}
        type="file"
        accept={FILE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="card-file-input"
        onChange={(e) => onFileChosen(e.target.files?.[0])}
      />

      {card ? (
        <CardFile file={card} plate={vehicle.plate} actions={replaceButton} />
      ) : (
        <>
          <div className="flex flex-col items-center justify-center gap-3 rounded-control border border-dashed border-control-border bg-surface p-6 text-center text-sm text-muted">
            <FileIcon size={28} />
            {t.empty}
          </div>
          <div className="flex [&>*]:flex-1">{replaceButton}</div>
        </>
      )}

      {upload.isPending && <ProgressBar value={upload.progress} label={es.files.uploading} />}

      {validationError && (
        <p role="alert" className="text-sm text-danger">
          {validationError}
        </p>
      )}

      {card && canRemove && (
        <Button
          variant="danger-ghost"
          size="sm"
          icon={<TrashIcon size={18} />}
          disabled={busy}
          className="self-start"
          onClick={() => setConfirmRemove(true)}
        >
          {t.remove}
        </Button>
      )}
      <p className="text-xs text-muted">{es.files.accepted}</p>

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
    </Card>
  );
}

/** "Vence en N días" / "Vence hoy" / "Vencida": blue when far, red outline within 15 days, red tint when past. */
export function CardExpiryBadge({
  expiresOn,
  today,
}: {
  expiresOn: IsoDate | null;
  today?: IsoDate;
}) {
  if (!expiresOn) return null;
  const t = es.circulationCard.badge;
  const state = getDueState(expiresOn, today);
  const days = daysUntil(expiresOn, today);
  if (state === 'overdue') return <Badge tone="danger">{t.overdue}</Badge>;
  return (
    <Badge tone={state === 'upcoming' ? 'danger-outline' : 'primary'}>
      {days === 0 ? t.today : t.inDays(days)}
    </Badge>
  );
}

function CardFile({
  file,
  plate,
  actions,
}: {
  file: StoredFileRef;
  plate: string;
  actions: ReactNode;
}) {
  const t = es.circulationCard;
  const blob = useStoredFile(file.id);
  const url = useObjectUrl(blob.data);
  const isPdf = isPdfType(file.mimeType);

  if (blob.isPending) {
    return (
      <LoadingSkeleton>
        <Skeleton className="h-24 w-full" />
      </LoadingSkeleton>
    );
  }
  if (blob.isError || !blob.data || !url) {
    return (
      <p role="alert" className="rounded-control bg-danger-tint p-4 text-sm text-danger">
        {es.files.loadError}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 rounded-control border border-border bg-canvas p-3">
        {isPdf ? (
          <span className="inline-flex h-thumb-h w-thumb-w shrink-0 items-center justify-center rounded-control bg-danger-tint text-danger">
            <FileIcon size={22} />
          </span>
        ) : (
          <img
            src={url}
            alt={t.previewAlt(plate)}
            className="h-thumb-h w-thumb-w shrink-0 rounded-control border border-border bg-bg object-cover"
          />
        )}
        <div className="min-w-0 text-sm">
          <p className="truncate font-medium" title={file.fileName}>
            {file.fileName}
          </p>
          <p className="text-muted">{formatFileSize(file.sizeBytes)}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3 [&>*]:flex-1">
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className={cn(buttonClasses('secondary'), 'min-w-0')}
        >
          <EyeIcon />
          {isPdf ? es.files.openPdf : es.files.openImage}
        </a>
        {actions}
      </div>
    </div>
  );
}
