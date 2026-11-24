import { useId, useRef, useState } from 'react';
import {
  Button,
  ConfirmDialog,
  DownloadIcon,
  EyeIcon,
  FileIcon,
  ProgressBar,
  RefreshIcon,
  LoadingSkeleton,
  Skeleton,
  TrashIcon,
  UploadIcon,
  useToast,
} from '@/components/ui';
import {
  ATTACHMENT_KIND_LABELS,
  ATTACHMENT_KINDS,
  type AttachmentKind,
  type PartAttachment,
  type StoredFileRef,
} from '@/domain';
import { useDownloadFile } from '@/features/files/api';
import { FILE_ACCEPT, isPdfType, validateUploadFile } from '@/features/files/file-rules';
import { FilePreviewModal } from '@/features/files/FilePreviewModal';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/error-message';
import { formatFileSize } from '@/lib/format';
import { usePartAttachments, useRemovePartAttachment, useUpdatePartAttachment } from './api';
import { newPendingUpload, type PendingUpload } from './attachment-uploads';

interface AttachmentsFieldProps {
  vehicleId: string;
  /** Saved part, or null while creating (files wait until the part exists). */
  partId: string | null;
  pending: PendingUpload[];
  onPendingChange: (next: PendingUpload[]) => void;
  /** Retries one failed upload (only possible once the part exists). */
  onRetry: (key: string) => void;
  disabled: boolean;
}

const kindOptions = ATTACHMENT_KINDS.map((kind) => ({
  value: kind,
  label: ATTACHMENT_KIND_LABELS[kind],
}));

export function AttachmentsField({
  vehicleId,
  partId,
  pending,
  onPendingChange,
  onRetry,
  disabled,
}: AttachmentsFieldProps) {
  const t = es.parts.attachments;
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [rejected, setRejected] = useState<string[]>([]);
  const [preview, setPreview] = useState<StoredFileRef | null>(null);
  const saved = usePartAttachments(partId);

  function addFiles(list: FileList | null) {
    // Copy first: FileList is live, and clearing the input (so the same file can be chosen
    // again) empties it in real browsers.
    const chosen = list ? Array.from(list) : [];
    if (inputRef.current) inputRef.current.value = '';
    if (chosen.length === 0) return;
    const accepted: PendingUpload[] = [];
    const errors: string[] = [];
    for (const file of chosen) {
      const error = validateUploadFile(file);
      if (error) errors.push(t.rejected(file.name, error));
      else accepted.push(newPendingUpload(file));
    }
    setRejected(errors);
    if (accepted.length > 0) onPendingChange([...pending, ...accepted]);
  }

  const updatePending = (key: string, change: Partial<PendingUpload>) =>
    onPendingChange(pending.map((p) => (p.key === key ? { ...p, ...change } : p)));

  const savedList = saved.data ?? [];
  const isEmpty = savedList.length === 0 && pending.length === 0;

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 sm:col-span-2">
      <div>
        <h3 id={titleId} className="text-base">
          {t.title}
        </h3>
        <p className="text-sm text-muted">{t.description}</p>
      </div>

      {partId && saved.isPending && (
        <LoadingSkeleton>
          <Skeleton className="h-touch w-full" />
        </LoadingSkeleton>
      )}
      {saved.isError && (
        <p role="alert" className="text-sm text-danger">
          {es.errors.loadTitle}
        </p>
      )}
      {isEmpty && !saved.isPending && <p className="text-sm text-muted">{t.empty}</p>}

      {(savedList.length > 0 || pending.length > 0) && (
        <ul className="flex flex-col gap-2">
          {savedList.map((attachment) => (
            <SavedAttachmentRow
              key={attachment.id}
              vehicleId={vehicleId}
              attachment={attachment}
              disabled={disabled}
              onPreview={() => setPreview(attachment.file)}
            />
          ))}
          {pending.map((item) => (
            <PendingRow
              key={item.key}
              item={item}
              disabled={disabled}
              canRetry={partId !== null}
              onKindChange={(kind) => updatePending(item.key, { kind })}
              onDiscard={() => onPendingChange(pending.filter((p) => p.key !== item.key))}
              onRetry={() => onRetry(item.key)}
            />
          ))}
        </ul>
      )}

      {rejected.length > 0 && (
        <ul role="alert" className="flex flex-col gap-1 text-sm text-danger">
          {rejected.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={FILE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="part-files-input"
        onChange={(e) => addFiles(e.target.files)}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          size="sm"
          icon={<UploadIcon size={18} />}
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          {t.add}
        </Button>
        <span className="text-xs text-muted">{es.files.accepted}</span>
      </div>

      <FilePreviewModal file={preview} onClose={() => setPreview(null)} />
    </section>
  );
}

function FileBadge({ mimeType }: { mimeType: string }) {
  return (
    <span
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-xl',
        isPdfType(mimeType) ? 'bg-danger-tint text-danger' : 'bg-primary-tint text-primary',
      )}
    >
      <FileIcon size={20} />
    </span>
  );
}

function KindSelect({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: AttachmentKind;
  disabled: boolean;
  onChange: (kind: AttachmentKind) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as AttachmentKind)}
      className="h-touch rounded-control border border-control-border bg-surface px-3 text-sm text-fg disabled:opacity-50"
    >
      {kindOptions.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

const rowClasses =
  'flex flex-wrap items-center gap-3 rounded-control border border-control-border bg-surface p-3';

function SavedAttachmentRow({
  vehicleId,
  attachment,
  disabled,
  onPreview,
}: {
  vehicleId: string;
  attachment: PartAttachment;
  disabled: boolean;
  onPreview: () => void;
}) {
  const t = es.parts.attachments;
  const toast = useToast();
  const name = attachment.file.fileName;
  const updateKind = useUpdatePartAttachment(vehicleId);
  const remove = useRemovePartAttachment(vehicleId);
  const download = useDownloadFile();
  const [confirming, setConfirming] = useState(false);
  // Removing an attachment is deleting a file (files.delete); changing its kind is parts.edit.
  const canRemove = useCan('files.delete');

  return (
    <li className={rowClasses}>
      <FileBadge mimeType={attachment.file.mimeType} />
      <div className="min-w-0 flex-1 basis-40 text-sm">
        <p className="truncate font-medium" title={name}>
          {name}
        </p>
        <p className="text-muted">
          {formatFileSize(attachment.file.sizeBytes)} · {t.uploaded}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <KindSelect
          label={t.kindOf(name)}
          value={attachment.kind}
          disabled={disabled || updateKind.isPending}
          onChange={(kind) =>
            updateKind.mutate(
              { id: attachment.id, kind },
              { onError: (e) => toast.show(errorMessage(e), 'error') },
            )
          }
        />
        <Button
          variant="ghost"
          size="sm"
          className="w-touch px-0"
          aria-label={t.preview(name)}
          icon={<EyeIcon size={18} />}
          onClick={onPreview}
        />
        <Button
          variant="ghost"
          size="sm"
          className="w-touch px-0"
          aria-label={es.files.downloadNamed(name)}
          icon={<DownloadIcon size={18} />}
          onClick={() =>
            download(attachment.file).catch((e: unknown) => toast.show(errorMessage(e), 'error'))
          }
        />
        {canRemove && (
          <Button
            variant="danger-ghost"
            size="sm"
            className="w-touch px-0"
            aria-label={t.remove(name)}
            icon={<TrashIcon size={18} />}
            disabled={disabled}
            onClick={() => setConfirming(true)}
          />
        )}
      </div>
      <ConfirmDialog
        open={confirming}
        title={t.removeTitle}
        message={t.removeMessage(name)}
        confirmLabel={es.common.delete}
        destructive
        loading={remove.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          remove.mutate(
            { id: attachment.id, partId: attachment.partId },
            {
              onSuccess: () => {
                setConfirming(false);
                toast.show(t.removed, 'success');
              },
              onError: (e) => toast.show(errorMessage(e), 'error'),
            },
          )
        }
      />
    </li>
  );
}

function PendingRow({
  item,
  disabled,
  canRetry,
  onKindChange,
  onDiscard,
  onRetry,
}: {
  item: PendingUpload;
  disabled: boolean;
  canRetry: boolean;
  onKindChange: (kind: AttachmentKind) => void;
  onDiscard: () => void;
  onRetry: () => void;
}) {
  const t = es.parts.attachments;
  const name = item.file.name;
  const busy = item.status === 'uploading';

  return (
    <li className={cn(rowClasses, item.status === 'error' && 'border-danger')}>
      <FileBadge mimeType={item.file.type} />
      <div className="min-w-0 flex-1 basis-40 text-sm">
        <p className="truncate font-medium" title={name}>
          {name}
        </p>
        <p className={item.status === 'error' ? 'text-danger' : 'text-muted'}>
          {formatFileSize(item.file.size)} · {item.status === 'error' ? t.failed : t.pending}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <KindSelect
          label={t.kindOf(name)}
          value={item.kind}
          disabled={disabled || busy}
          onChange={onKindChange}
        />
        {item.status === 'error' && canRetry && (
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshIcon size={18} />}
            aria-label={t.retryNamed(name)}
            disabled={disabled}
            onClick={onRetry}
          >
            {t.retry}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="w-touch px-0"
          aria-label={t.discardNamed(name)}
          icon={<TrashIcon size={18} />}
          disabled={disabled || busy}
          onClick={onDiscard}
        />
      </div>
      {busy && (
        <ProgressBar
          className="w-full"
          value={item.progress}
          label={es.files.uploadingNamed(name)}
        />
      )}
      {item.status === 'error' && item.error && (
        <p role="alert" className="w-full text-sm text-danger">
          {item.error}
        </p>
      )}
    </li>
  );
}
