import { TruckIcon } from '@/components/ui';
import type { Vehicle } from '@/domain';
import { StoredImage } from '@/features/files/StoredImage';

/** 64 × 44 px, the list thumbnail size of the v2 design. */
const BOX =
  'h-thumb-h w-thumb-w shrink-0 overflow-hidden rounded-control border border-border bg-surface';

/** Primary truck photo for lists, or a truck icon when the vehicle has no photos. Decorative. */
export function VehicleThumbnail({ vehicle }: { vehicle: Vehicle }) {
  const primary = vehicle.photos.find((p) => p.isPrimary);
  const placeholder = (
    <span
      className={`${BOX} flex items-center justify-center text-muted`}
      data-testid="thumb-empty"
    >
      <TruckIcon size={22} />
    </span>
  );
  if (!primary) return placeholder;
  return (
    <StoredImage
      fileId={primary.file.id}
      alt=""
      skeleton={false}
      className={`${BOX} object-cover`}
      fallback={placeholder}
    />
  );
}
