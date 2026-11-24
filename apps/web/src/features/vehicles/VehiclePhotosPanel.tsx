import { useId, useState } from 'react';
import {
  Badge,
  Button,
  ConfirmDialog,
  Card,
  ImageIcon,
  PlusIcon,
  ProgressBar,
  StarIcon,
  TrashIcon,
  useToast,
} from '@/components/ui';
import { MAX_VEHICLE_PHOTOS } from '@/data';
import type { StoredFileRef, Vehicle, VehiclePhoto } from '@/domain';
import { FilePreviewModal } from '@/features/files/FilePreviewModal';
import { validateImageFile } from '@/features/files/file-rules';
import { MobilePickerButtons } from '@/features/files/ImagePickerButtons';
import { useImagePicker } from '@/features/files/useImagePicker';
import { StoredImage } from '@/features/files/StoredImage';
import { useCan } from '@/hooks/useAuth';
import { es } from '@/i18n/es';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/error-message';
import { useAddVehiclePhoto, useRemoveVehiclePhoto, useSetPrimaryVehiclePhoto } from './api';
import { useCrossfade } from './useCrossfade';

interface UploadItem {
  key: string;
  name: string;
  progress: number;
}

/**
 * Truck photos (v2): the shown photo large (the primary one first, 320 px tall), a strip of
 * thumbnails that pick which photo is shown, and a dashed tile to add more (tablet / desktop;
 * mobile keeps "Tomar foto" and "Elegir de la galería"). Enlarged view, primary photo and delete.
 */
export function VehiclePhotosPanel({ vehicle }: { vehicle: Vehicle }) {
  const t = es.vehiclePhotos;
  const toast = useToast();
  const titleId = useId();
  const add = useAddVehiclePhoto(vehicle.id);
  const remove = useRemoveVehiclePhoto(vehicle.id);
  const setPrimary = useSetPrimaryVehiclePhoto(vehicle.id);

  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [messages, setMessages] = useState<string[]>([]);
  const [previewing, setPreviewing] = useState<StoredFileRef | null>(null);
  const [removing, setRemoving] = useState<VehiclePhoto | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const photos = vehicle.photos;
  const uploading = uploads.length > 0;
  const full = photos.length >= MAX_VEHICLE_PHOTOS;
  const busy = remove.isPending || setPrimary.isPending;
  // Removing a photo is deleting (files.delete); adding and marking primary is editing.
  const canRemove = useCan('files.delete');
  // The chosen photo, or the primary one (also after the chosen one is deleted).
  const shown =
    photos.find((p) => p.id === selectedId) ?? photos.find((p) => p.isPrimary) ?? photos[0];
  const shownIndex = shown ? photos.indexOf(shown) : -1;
  // When the shown photo changes, the old one stays underneath while the new one fades in.
  const previousId = useCrossfade(shown?.id);
  const previous = previousId ? photos.find((p) => p.id === previousId) : undefined;

  async function onFiles(files: File[]) {
    const problems: string[] = [];
    const valid = files.filter((file) => {
      const error = validateImageFile(file);
      if (error) problems.push(`${file.name}: ${error}`);
      return !error;
    });
    const room = Math.max(0, MAX_VEHICLE_PHOTOS - photos.length);
    if (valid.length > room) problems.push(t.tooMany(room, MAX_VEHICLE_PHOTOS));
    const accepted = valid.slice(0, room);
    setMessages(problems);
    if (accepted.length === 0) return;

    const items = accepted.map((file, i) => ({
      key: `${Date.now()}-${i}`,
      name: file.name,
      progress: 0,
    }));
    setUploads(items);
    let saved = 0;
    // One at a time, each with its own progress bar.
    for (const [i, file] of accepted.entries()) {
      const key = items[i]?.key ?? '';
      try {
        await add.mutateAsync({
          file,
          onProgress: (progress) =>
            setUploads((list) => list.map((u) => (u.key === key ? { ...u, progress } : u))),
        });
        saved++;
      } catch (error) {
        setMessages((list) => [...list, `${file.name}: ${errorMessage(error)}`]);
      }
      setUploads((list) => list.filter((u) => u.key !== key));
    }
    if (saved > 0) toast.show(t.uploaded(saved), 'success');
  }

  const picker = useImagePicker({
    multiple: true,
    onFiles: (files) => void onFiles(files),
    testId: 'vehicle-photos',
  });

  return (
    <Card as="section" aria-labelledby={titleId} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div>
          <h2 id={titleId} className="text-section">
            {t.title}
          </h2>
          <p className="mt-1 text-sm text-muted">{t.description}</p>
        </div>
        <p className="text-sm text-muted tabular-nums">
          {t.count(photos.length, MAX_VEHICLE_PHOTOS)}
        </p>
      </div>
      {picker.inputs}

      {shown ? (
        <div className="flex flex-col gap-3">
          <div className="relative">
            <button
              type="button"
              onClick={() => setPreviewing(shown.file)}
              aria-label={t.view(shown.file.fileName)}
              className="relative block w-full overflow-hidden rounded-control border border-border bg-surface"
            >
              {previous && (
                <StoredImage
                  key={`previous-${previous.id}`}
                  fileId={previous.file.id}
                  alt=""
                  skeleton={false}
                  className="absolute inset-0 h-photo w-full object-cover"
                />
              )}
              <StoredImage
                key={shown.id}
                fileId={shown.file.id}
                alt={t.alt(vehicle.plate, shownIndex + 1)}
                skeleton={false}
                className={cn(
                  'relative h-photo w-full object-cover',
                  previous && 'animate-crossfade',
                )}
                fallback={
                  <span className="flex h-photo items-center justify-center text-muted">
                    <ImageIcon size={32} />
                  </span>
                }
              />
            </button>
            {shown.isPrimary && (
              <span className="pointer-events-none absolute top-3 left-3">
                <Badge tone="primary" icon={<StarIcon size={14} />} className="shadow-raised">
                  {t.primary}
                </Badge>
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 truncate text-sm text-muted" title={shown.file.fileName}>
              {shown.file.fileName}
            </p>
            <div className="flex flex-wrap gap-1">
              {!shown.isPrimary && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<StarIcon />}
                  disabled={busy}
                  aria-label={t.makePrimaryNamed(shown.file.fileName)}
                  onClick={() =>
                    setPrimary.mutate(shown.id, {
                      onSuccess: () => toast.show(t.primaryChanged, 'success'),
                      onError: (e) => toast.show(errorMessage(e), 'error'),
                    })
                  }
                >
                  {t.makePrimary}
                </Button>
              )}
              {canRemove && (
                <Button
                  variant="danger-ghost"
                  size="sm"
                  className="w-touch px-0"
                  icon={<TrashIcon />}
                  disabled={busy}
                  aria-label={t.remove(shown.file.fileName)}
                  title={es.common.delete}
                  onClick={() => setRemoving(shown)}
                />
              )}
            </div>
          </div>
        </div>
      ) : (
        !uploading && (
          <div className="flex h-photo flex-col items-center justify-center gap-3 rounded-control border border-dashed border-control-border bg-surface p-6 text-center text-sm text-muted">
            <ImageIcon size={32} />
            {t.empty}
          </div>
        )
      )}

      <ul aria-label={t.galleryLabel(vehicle.plate)} className="flex flex-wrap gap-2">
        {photos.map((photo) => (
          <li key={photo.id}>
            <button
              type="button"
              aria-label={t.show(photo.file.fileName)}
              aria-pressed={photo.id === shown?.id}
              onClick={() => setSelectedId(photo.id)}
              className={cn(
                'relative block h-thumb-h w-thumb-w overflow-hidden rounded-control border-2 bg-surface',
                photo.id === shown?.id ? 'border-primary' : 'border-transparent',
              )}
            >
              <StoredImage
                fileId={photo.file.id}
                // Decorative: the button already says "Mostrar <file>".
                alt=""
                skeleton={false}
                className="size-full object-cover"
                fallback={
                  <span className="flex size-full items-center justify-center text-muted">
                    <ImageIcon size={18} />
                  </span>
                }
              />
              {photo.isPrimary && (
                <span className="absolute top-0.5 left-0.5 inline-flex size-5 items-center justify-center rounded-full bg-primary text-on-primary">
                  <StarIcon size={12} />
                  <span className="sr-only">{t.primary}</span>
                </span>
              )}
            </button>
          </li>
        ))}
        {!full && (
          <li className="max-sm:hidden">
            <button
              type="button"
              onClick={picker.openGallery}
              disabled={uploading}
              title={t.upload}
              className="flex h-thumb-h w-thumb-w items-center justify-center rounded-control border-2 border-dashed border-control-border bg-bg text-primary transition-colors hover:border-primary hover:bg-primary-wash disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PlusIcon size={22} />
              <span className="sr-only">{t.upload}</span>
            </button>
          </li>
        )}
      </ul>

      {uploads.map((u) => (
        <ProgressBar key={u.key} value={u.progress} label={es.files.uploadingNamed(u.name)} />
      ))}

      {messages.length > 0 && (
        <ul role="alert" className="flex flex-col gap-1 text-sm text-danger">
          {messages.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}

      {full ? (
        <p className="text-sm text-muted">{t.limitReached(MAX_VEHICLE_PHOTOS)}</p>
      ) : (
        <div className="flex flex-wrap gap-3 empty:hidden sm:hidden [&>button]:flex-1">
          <MobilePickerButtons
            variant={photos.length === 0 ? 'primary' : 'secondary'}
            disabled={uploading}
            loading={uploading}
            openCamera={picker.openCamera}
            openGallery={picker.openGallery}
          />
        </div>
      )}
      <p className="text-xs text-muted">{es.files.acceptedImages}</p>

      <FilePreviewModal file={previewing} onClose={() => setPreviewing(null)} />
      <ConfirmDialog
        open={removing !== null}
        title={t.removeTitle}
        message={t.removeMessage(removing?.isPrimary ?? false)}
        confirmLabel={es.common.delete}
        destructive
        loading={remove.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          remove.mutate(removing.id, {
            onSuccess: () => {
              setRemoving(null);
              toast.show(t.removed, 'success');
            },
            onError: (e) => toast.show(errorMessage(e), 'error'),
          });
        }}
      />
    </Card>
  );
}
