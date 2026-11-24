import { useId, useState } from 'react';
import {
  Badge,
  Button,
  ConfirmDialog,
  Card,
  ImageIcon,
  ProgressBar,
  StarIcon,
  TrashIcon,
  useToast,
} from '@/components/ui';
import { MAX_VEHICLE_PHOTOS } from '@/data';
import type { StoredFileRef, Vehicle, VehiclePhoto } from '@/domain';
import { FilePreviewModal } from '@/features/files/FilePreviewModal';
import { validateImageFile } from '@/features/files/file-rules';
import { ImagePickerButtons } from '@/features/files/ImagePickerButtons';
import { StoredImage } from '@/features/files/StoredImage';
import { es } from '@/i18n/es';
import { errorMessage } from '@/lib/error-message';
import { useAddVehiclePhoto, useRemoveVehiclePhoto, useSetPrimaryVehiclePhoto } from './api';

interface UploadItem {
  key: string;
  name: string;
  progress: number;
}

/** Truck photos: grid gallery, multi upload, enlarged view, primary photo and delete. */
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

  const photos = vehicle.photos;
  const uploading = uploads.length > 0;
  const full = photos.length >= MAX_VEHICLE_PHOTOS;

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

      {photos.length === 0 && !uploading ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-control border border-dashed border-control-border bg-surface p-6 text-center text-sm text-muted">
          <ImageIcon size={28} />
          {t.empty}
        </div>
      ) : (
        <ul
          aria-label={t.galleryLabel(vehicle.plate)}
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
        >
          {photos.map((photo, index) => (
            <PhotoTile
              key={photo.id}
              photo={photo}
              alt={t.alt(vehicle.plate, index + 1)}
              busy={remove.isPending || setPrimary.isPending}
              onView={() => setPreviewing(photo.file)}
              onRemove={() => setRemoving(photo)}
              onMakePrimary={() =>
                setPrimary.mutate(photo.id, {
                  onSuccess: () => toast.show(t.primaryChanged, 'success'),
                  onError: (e) => toast.show(errorMessage(e), 'error'),
                })
              }
            />
          ))}
        </ul>
      )}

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
        <ImagePickerButtons
          label={t.upload}
          multiple
          loading={uploading}
          disabled={uploading}
          variant={photos.length === 0 ? 'primary' : 'secondary'}
          onFiles={(files) => void onFiles(files)}
          testId="vehicle-photos"
        />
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

interface PhotoTileProps {
  photo: VehiclePhoto;
  alt: string;
  busy: boolean;
  onView: () => void;
  onRemove: () => void;
  onMakePrimary: () => void;
}

function PhotoTile({ photo, alt, busy, onView, onRemove, onMakePrimary }: PhotoTileProps) {
  const t = es.vehiclePhotos;
  const name = photo.file.fileName;
  return (
    <li className="flex min-w-0 flex-col gap-2">
      <div className="relative">
        <button
          type="button"
          onClick={onView}
          aria-label={t.view(name)}
          className="block w-full overflow-hidden rounded-control border border-control-border bg-surface"
        >
          <StoredImage
            fileId={photo.file.id}
            alt={alt}
            className="aspect-[4/3] w-full object-cover"
            fallback={
              <span className="flex aspect-[4/3] items-center justify-center text-muted">
                <ImageIcon size={28} />
              </span>
            }
          />
        </button>
        {photo.isPrimary && (
          <span className="pointer-events-none absolute top-2 left-2">
            <Badge tone="primary" icon={<StarIcon size={14} />} className="shadow-raised">
              {t.primary}
            </Badge>
          </span>
        )}
      </div>
      <div className="flex items-center justify-end gap-1">
        {!photo.isPrimary && (
          <Button
            variant="ghost"
            size="sm"
            className="px-2.5"
            icon={<StarIcon />}
            disabled={busy}
            aria-label={t.makePrimaryNamed(name)}
            title={t.makePrimary}
            onClick={onMakePrimary}
          />
        )}
        <Button
          variant="danger-ghost"
          size="sm"
          className="px-2.5"
          icon={<TrashIcon />}
          disabled={busy}
          aria-label={t.remove(name)}
          title={es.common.delete}
          onClick={onRemove}
        />
      </div>
    </li>
  );
}
