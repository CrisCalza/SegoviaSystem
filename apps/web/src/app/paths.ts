export const FLEETS_PATH = '/flotas';
export const USERS_PATH = '/usuarios';
export const EMPLOYEES_PATH = '/empleados';
export const NEW_EMPLOYEE_PATH = '/empleados/nuevo';
export const CATALOGS_PATH = '/catalogos';
export const employeePath = (employeeId: string) => `/empleados/${employeeId}`;
export const fleetVehiclesPath = (fleetId: string) => `/flotas/${fleetId}/vehiculos`;
export const vehiclePath = (vehicleId: string) => `/vehiculos/${vehicleId}`;
