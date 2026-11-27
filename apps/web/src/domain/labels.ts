import type {
  EmployeeRoleCode,
  FuelType,
  MaintenanceStatus,
  PartFileKind,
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
