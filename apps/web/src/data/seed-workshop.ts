import type {
  Diagnosis,
  DiagnosisItem,
  InventoryMovement,
  Part,
  WorkOrder,
  WorkOrderItem,
} from '@/domain';
import { addDays } from '@/lib/calendar';
import { SEED_ADMIN_USER_ID } from './seed-purchases';

/**
 * Phase D sample data: diagnoses in every state (open, approved, rejected, closed) and work
 * orders in every state (open, in progress, closed, cancelled). The closed order took its parts
 * out of the inventory (work movements), only from parts with enough stock. Fictitious data.
 */

const T = '2026-01-20T08:00:00.000Z';
const stamp = { createdAt: T, updatedAt: T };

export interface WorkshopSeed {
  diagnoses: Diagnosis[];
  diagnosisItems: DiagnosisItem[];
  workOrders: WorkOrder[];
  workOrderItems: WorkOrderItem[];
  /** Exits of the closed work order (kind work), appended to the ledger. */
  workMovements: InventoryMovement[];
}

export function makeWorkshop(
  today: string,
  parts: Part[],
  movements: InventoryMovement[],
): WorkshopSeed {
  const stock = new Map<string, number>();
  for (const m of movements) stock.set(m.partId, (stock.get(m.partId) ?? 0) + m.quantityDelta);
  const active = parts.filter((p) => p.isActive);
  const withStock = active.filter((p) => (stock.get(p.id) ?? 0) >= 4);
  const without = active.filter((p) => (stock.get(p.id) ?? 0) <= 0);
  const pick = (list: Part[], i: number) => list[i]?.id ?? active[i]?.id ?? 'part-001';
  const a = pick(withStock, 0);
  const b = pick(withStock, 1);
  const short = pick(without, 0);

  const dx = (
    id: string,
    vehicleId: string,
    daysAgo: number,
    findings: string,
    status: Diagnosis['status'],
    notes: string | null = null,
  ): Diagnosis => ({
    id,
    vehicleId,
    reportedBy: 'emp-04',
    diagnosedOn: addDays(today, -daysAgo),
    mileageKm: null,
    findings,
    status,
    notes,
    ...stamp,
  });
  const diagnoses: Diagnosis[] = [
    dx('dx-1', 'veh-1-15', 2, 'Ruido en frenos traseros al detenerse', 'open'),
    dx('dx-2', 'veh-1-16', 6, 'Fuga de aceite en el cárter', 'approved'),
    dx(
      'dx-3',
      'veh-1-17',
      9,
      'Vibración leve en la cabina',
      'rejected',
      'Motivo de rechazo: revisado en ruta, no requiere repuestos',
    ),
    dx('dx-4', 'veh-2-02', 20, 'Filtro de aire saturado', 'closed'),
  ];
  const item = (diagnosisId: string, partId: string, quantity: number): DiagnosisItem => ({
    diagnosisId,
    partId,
    quantity,
    ...stamp,
  });
  const diagnosisItems = [
    item('dx-1', a, 2),
    item('dx-1', short, 1),
    item('dx-2', b, 1),
    item('dx-3', a, 1),
    item('dx-4', a, 1),
  ];

  const wo = (
    id: string,
    number: number,
    vehicleId: string,
    mechanicId: string,
    status: WorkOrder['status'],
    openedAgo: number,
    extra: Partial<WorkOrder> = {},
  ): WorkOrder => ({
    id,
    number,
    vehicleId,
    mechanicId,
    diagnosisId: null,
    maintenanceId: null,
    status,
    openedOn: addDays(today, -openedAgo),
    closedOn: null,
    mileageKm: null,
    description: null,
    notes: null,
    createdBy: SEED_ADMIN_USER_ID,
    ...stamp,
    ...extra,
  });
  const workOrders: WorkOrder[] = [
    wo('wo-1', 1, 'veh-2-02', 'emp-05', 'closed', 18, {
      diagnosisId: 'dx-4',
      description: 'Filtro de aire saturado',
      closedOn: addDays(today, -15),
      mileageKm: 0,
      notes: 'Cambio de filtro hecho',
    }),
    wo('wo-2', 2, 'veh-1-16', 'emp-04', 'open', 5, {
      diagnosisId: 'dx-2',
      description: 'Fuga de aceite en el cárter',
    }),
    wo('wo-3', 3, 'veh-1-18', 'emp-06', 'in_progress', 3, {
      description: 'Revisión general de luces',
    }),
    wo('wo-4', 4, 'veh-1-19', 'emp-05', 'cancelled', 12, {
      description: 'Cambio de llantas (se hizo en otro taller)',
      notes: 'Motivo de anulación: se resolvió fuera',
    }),
  ];
  const wItem = (
    id: string,
    workOrderId: string,
    partId: string,
    quantity: number,
    unitCost: number,
  ): WorkOrderItem => ({ id, workOrderId, partId, quantity, unitCost, ...stamp });
  const workOrderItems = [
    wItem('woi-1', 'wo-1', a, 1, 12.5),
    wItem('woi-2', 'wo-2', b, 1, 18),
    wItem('woi-3', 'wo-3', a, 1, 12.5),
    wItem('woi-4', 'wo-4', b, 4, 18),
  ];
  const workMovements: InventoryMovement[] = [
    {
      id: 'mov-work-1',
      partId: a,
      quantityDelta: -1,
      kind: 'work',
      purchaseOrderItemId: null,
      workOrderItemId: 'woi-1',
      reason: null,
      movedOn: addDays(today, -15),
      createdBy: SEED_ADMIN_USER_ID,
      createdAt: T,
    },
  ];
  return { diagnoses, diagnosisItems, workOrders, workOrderItems, workMovements };
}
