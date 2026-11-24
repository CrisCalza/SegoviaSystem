/**
 * Query keys. Prefix-based so a mutation can invalidate a whole family
 * (e.g. ['vehicles'] refreshes every vehicle list and detail).
 */
export const queryKeys = {
  currentUser: ['auth', 'current-user'] as const,
  users: ['users'] as const,
  fleets: ['fleets'] as const,
  fleetsWithStats: ['fleets', 'with-stats'] as const,
  fleet: (id: string) => ['fleets', 'detail', id] as const,
  vehicles: ['vehicles'] as const,
  vehiclesAll: ['vehicles', 'all'] as const,
  vehiclesByFleet: (fleetId: string) => ['vehicles', 'by-fleet', fleetId] as const,
  vehicle: (id: string) => ['vehicles', 'detail', id] as const,
  file: (id: string) => ['files', id] as const,
  partsByVehicle: (vehicleId: string) => ['parts', 'by-vehicle', vehicleId] as const,
  partAttachments: (partId: string) => ['parts', 'attachments', partId] as const,
  maintenances: ['maintenances'] as const,
  maintenancesScheduled: ['maintenances', 'scheduled'] as const,
  maintenancesByVehicle: (vehicleId: string) => ['maintenances', 'by-vehicle', vehicleId] as const,
};
