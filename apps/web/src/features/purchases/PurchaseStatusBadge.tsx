import { Badge, type BadgeTone } from '@/components/ui';
import { PURCHASE_ORDER_STATUS_LABELS, type PurchaseOrderStatus } from '@/domain';

const TONE: Record<PurchaseOrderStatus, BadgeTone> = {
  draft: 'muted',
  sent: 'outline',
  received: 'primary',
  cancelled: 'neutral',
};

/** Order state, always with text. */
export function PurchaseStatusBadge({ status }: { status: PurchaseOrderStatus }) {
  return <Badge tone={TONE[status]}>{PURCHASE_ORDER_STATUS_LABELS[status]}</Badge>;
}
