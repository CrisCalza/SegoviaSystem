import { PlusIcon } from '@/components/ui';
import { es } from '@/i18n/es';

/** Dashed card at the end of the fleet grid that opens the "Nueva flota" form. */
export function NewFleetTile({ onClick }: { onClick: () => void }) {
  const t = es.fleets;
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-full min-h-48 w-full flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed border-control-border bg-bg p-6 text-center transition-[translate,border-color,background-color] duration-(--dur-hover) ease-out motion-safe:hover:-translate-y-[3px] hover:border-primary hover:bg-primary-wash"
    >
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-primary-tint text-primary">
        <PlusIcon size={24} />
      </span>
      <span className="font-display text-lg font-semibold">{t.newFleet}</span>
      <span className="text-sm text-muted">{t.newFleetHint}</span>
    </button>
  );
}
