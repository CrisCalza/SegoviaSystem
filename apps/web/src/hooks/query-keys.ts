export const queryKeys = {
  currentUser: ['auth', 'current-user'] as const,
  fleets: ['fleets'] as const,
  fleet: (id: string) => ['fleets', id] as const,
  vehiclesByFleet: (fleetId: string) => ['vehicles', 'by-fleet', fleetId] as const,
  vehicle: (id: string) => ['vehicles', id] as const,
  partsByVehicle: (vehicleId: string) => ['parts', 'by-vehicle', vehicleId] as const,
  maintenancesByVehicle: (vehicleId: string) => ['maintenances', 'by-vehicle', vehicleId] as const,
};
