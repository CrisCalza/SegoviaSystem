import type {
  EmployeeRoleCode,
  FuelType,
  MaintenanceStatus,
  PartFileKind,
  MovementKind,
  PurchaseFileKind,
  PurchaseOrderStatus,
  DiagnosisStatus,
  WorkOrderStatus,
  UserRole,
  VehicleStatus,
  VehicleType,
} from './enums';

/** Spanish (El Salvador) UI labels for domain enums. */
export const USER_ROLE_LABELS: Record<UserRole, string> = {
  fleet_admin: 'Administrador',
  manager: 'Jefatura',
  operator: 'Operario',
  operations: 'Operación (reservado)',
  driver: 'Piloto',
  observer: 'Observador',
};

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  truck: 'Camión',
  refrigerated_truck: 'Camión refrigerado',
  van: 'Panel',
  pickup: 'Pick-up',
  motorcycle: 'Motocicleta',
};

export const FUEL_TYPE_LABELS: Record<FuelType, string> = {
  diesel: 'Diésel',
  gasoline: 'Gasolina',
  hybrid: 'Híbrido',
  electric: 'Eléctrico',
};

export const VEHICLE_STATUS_LABELS: Record<VehicleStatus, string> = {
  available: 'Disponible',
  in_shop: 'En taller',
  out_of_service: 'Fuera de servicio',
};

export const PART_FILE_KIND_LABELS: Record<PartFileKind, string> = {
  photo: 'Foto',
  datasheet: 'Ficha técnica',
  other: 'Otro',
};

export const MAINTENANCE_STATUS_LABELS: Record<MaintenanceStatus, string> = {
  scheduled: 'Programado',
  completed: 'Hecho',
  cancelled: 'Cancelado',
};

export const EMPLOYEE_ROLE_LABELS: Record<EmployeeRoleCode, string> = {
  buyer: 'Comprador',
  mechanic: 'Mecánico',
  driver: 'Piloto',
  administrator: 'Administrador',
};

export const PURCHASE_ORDER_STATUS_LABELS: Record<PurchaseOrderStatus, string> = {
  draft: 'Borrador',
  sent: 'Enviada',
  received: 'Recibida',
  cancelled: 'Anulada',
};

export const PURCHASE_FILE_KIND_LABELS: Record<PurchaseFileKind, string> = {
  invoice: 'Factura',
  other: 'Otro',
};

export const MOVEMENT_KIND_LABELS: Record<MovementKind, string> = {
  purchase: 'Compra',
  work: 'Orden de trabajo',
  adjustment: 'Ajuste',
};

/** OC-000123 */
export const DIAGNOSIS_STATUS_LABELS: Record<DiagnosisStatus, string> = {
  open: 'Abierto',
  approved: 'Aprobado',
  rejected: 'Rechazado',
  closed: 'Cerrado',
};

export const WORK_ORDER_STATUS_LABELS: Record<WorkOrderStatus, string> = {
  open: 'Abierta',
  in_progress: 'En curso',
  closed: 'Cerrada',
  cancelled: 'Anulada',
};

/** OT-000123. */
export function formatWorkOrderNumber(n: number): string {
  return `OT-${String(n).padStart(6, '0')}`;
}

export function formatPurchaseNumber(n: number): string {
  return `OC-${String(n).padStart(6, '0')}`;
}
