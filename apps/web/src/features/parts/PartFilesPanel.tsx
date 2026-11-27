import { useRef, useState } from 'react';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  FileIcon,
  PlusIcon,
  Select,
  TrashIcon,
  useToast,
} from '@/components/ui';
import { PART_FILE_KIND_LABELS, PART_FILE_KINDS, type PartFile, type PartFileKind } from '@/domain';
import { FilePreviewModal } from '@/features/files/FilePreviewModal';
import { FILE_ACCEPT, validateUploadFile } from '@/features/files/file-rules';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { formatFileSize } from '@/lib/format';
import { useAddPartFile, usePartFiles, useRemovePartFile, useSetPartFileKind } from './api';

const KIND_OPTIONS = PART_FILE_KINDS.map((k) => ({ value: k, label: PART_FILE_KIND_LABELS[k] }));

/** Photos and datasheets of a catalog part (part_files). */
export function PartFilesPanel({ partId }: { partId: string }) {
  const t = es.parts.files;
  const files = usePartFiles(partId);
  const add = useAddPartFile(partId);
  const setKind = useSetPartFileKind(partId);
  const remove = useRemovePartFile(partId);
  const canUpload = useCan('files.upload');
  const canDelete = useCan('files.delete');
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [kind, setNewKind] = useState<PartFileKind>('photo');
  const [preview, setPreview] = useState<PartFile | null>(null);
  const [removing, setRemoving] = useState<PartFile | null>(null);

  function upload(file: File) {
    const problem = validateUploadFile(file);
    if (problem) {
      toast.show(problem, 'error');
      return;
    }
    add.mutate(
      { file, kind },
      {
        onSuccess: () => toast.show(t.added, 'success'),
        onError: (error) => toast.show(errorMessage(error), 'error'),
      },
    );
  }

  return (
    <Card>
      <h2 className="mb-4 font-display text-section">{t.title}</h2>
      {canUpload && (
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-[1_1_10rem]">
            <Select
              label={t.kind}
              options={KIND_OPTIONS}
              value={kind}
              onChange={(e) => setNewKind(e.target.value as PartFileKind)}
            />
          </div>
          <Button
            variant="secondary"
            icon={<PlusIcon />}
            loading={add.isPending}
            onClick={() => inputRef.current?.click()}
          >
            {add.isPending ? t.uploading : t.add}
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept={FILE_ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) upload(file);
            }}
          />
        </div>
      )}
      {files.isPending ? null : files.isError ? (
        <p role="alert" className="text-sm text-danger">
          {es.errors.loadTitle}
        </p>
      ) : files.data.length === 0 ? (
        <EmptyState title={t.empty} />
      ) : (
        <ul className="flex flex-col gap-2">
          {files.data.map((f) => (
            <li
              key={f.id}
              className="flex flex-wrap items-center gap-3 rounded-control border border-border p-3"
            >
              <FileIcon size={20} className="text-muted" />
              <button
                type="button"
                className="min-h-touch min-w-0 flex-1 truncate text-left font-medium text-primary underline-offset-4 hover:underline"
                onClick={() => setPreview(f)}
                aria-label={t.open(f.file.fileName)}
              >
                {f.file.fileName}
              </button>
              <span className="text-sm text-muted">{formatFileSize(f.file.sizeBytes)}</span>
              {canUpload ? (
                <select
                  aria-label={t.kindOf(f.file.fileName)}
                  className="h-touch rounded-control border border-control-border bg-bg px-2 text-sm"
                  value={f.kind}
                  onChange={(e) =>
                    setKind.mutate(
                      { fileId: f.id, kind: e.target.value as PartFileKind },
                      { onError: (error) => toast.show(errorMessage(error), 'error') },
                    )
                  }
                >
                  {KIND_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-sm">{PART_FILE_KIND_LABELS[f.kind]}</span>
              )}
              {canDelete && (
                <Button
                  variant="danger-ghost"
                  size="sm"
                  aria-label={t.remove(f.file.fileName)}
                  icon={<TrashIcon />}
                  onClick={() => setRemoving(f)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <FilePreviewModal file={preview?.file ?? null} onClose={() => setPreview(null)} />
      <ConfirmDialog
        open={removing !== null}
        title={t.removeTitle}
        message={removing ? t.removeMessage(removing.file.fileName) : ''}
        confirmLabel={es.common.delete}
        destructive
        loading={remove.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() =>
          removing &&
          remove.mutate(removing.id, {
            onSuccess: () => {
              setRemoving(null);
              toast.show(t.removed, 'success');
            },
            onError: (error) => {
              setRemoving(null);
              toast.show(errorMessage(error), 'error');
            },
          })
        }
      />
    </Card>
  );
}
