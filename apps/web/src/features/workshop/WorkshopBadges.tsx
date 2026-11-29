import { Badge, type BadgeTone } from '@/components/ui';
import {
  DIAGNOSIS_STATUS_LABELS,
  WORK_ORDER_STATUS_LABELS,
  type DiagnosisStatus,
  type WorkOrderStatus,
} from '@/domain';

const DIAGNOSIS_TONE: Record<DiagnosisStatus, BadgeTone> = {
  open: 'outline',
  approved: 'primary',
  rejected: 'neutral',
  closed: 'muted',
};

const WORK_ORDER_TONE: Record<WorkOrderStatus, BadgeTone> = {
  open: 'outline',
  in_progress: 'primary',
  closed: 'muted',
  cancelled: 'neutral',
};

/** Diagnosis state, always with text. */
export function DiagnosisStatusBadge({ status }: { status: DiagnosisStatus }) {
  return <Badge tone={DIAGNOSIS_TONE[status]}>{DIAGNOSIS_STATUS_LABELS[status]}</Badge>;
}

/** Work order state, always with text. */
export function WorkOrderStatusBadge({ status }: { status: WorkOrderStatus }) {
  return <Badge tone={WORK_ORDER_TONE[status]}>{WORK_ORDER_STATUS_LABELS[status]}</Badge>;
}
