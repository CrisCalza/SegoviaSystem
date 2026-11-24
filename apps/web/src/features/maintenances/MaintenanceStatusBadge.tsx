import { Badge, CheckIcon, type BadgeTone } from '@/components/ui';
import { es } from '@/i18n/es';
import type { MaintenanceState } from './dates';

/**
 * Vencido = red tint with an icon, Próximo = red outline within 15 days / blue later,
 * Hecho = gray with a check, Cancelado = gray outline.
 */
const TONES: Record<MaintenanceState, BadgeTone> = {
  overdue: 'danger',
  due_soon: 'danger-outline',
  upcoming: 'primary',
  completed: 'neutral',
  cancelled: 'muted',
};

export function MaintenanceStatusBadge({ state }: { state: MaintenanceState }) {
  return (
    <Badge tone={TONES[state]} icon={state === 'completed' ? <CheckIcon size={14} /> : undefined}>
      {es.maintenances.states[state]}
    </Badge>
  );
}
