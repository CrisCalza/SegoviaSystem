import { Badge, type BadgeTone } from '@/components/ui';
import { es } from '@/i18n/es';
import type { MaintenanceState } from './dates';

/** Vencido = red, Próximo = amber within 15 days / accent blue later, Hecho = green, Cancelado = gray. */
const TONES: Record<MaintenanceState, BadgeTone> = {
  overdue: 'danger',
  due_soon: 'warning',
  upcoming: 'accent',
  completed: 'success',
  cancelled: 'neutral',
};

export function MaintenanceStatusBadge({ state }: { state: MaintenanceState }) {
  return <Badge tone={TONES[state]}>{es.maintenances.states[state]}</Badge>;
}
