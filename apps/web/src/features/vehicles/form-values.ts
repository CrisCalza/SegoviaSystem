import type { Vehicle } from '@/domain';
import type { VehicleFormInput } from './schemas';

/** Form values (strings) for a vehicle, or empty values for a new one. */
export function toFormInput(vehicle: Vehicle | null, defaultFleetId = ''): VehicleFormInput {
  return {
    fleetId: vehicle?.fleetId ?? defaultFleetId,
    internalCode: vehicle?.internalCode ?? '',
    plate: vehicle?.plate ?? '',
    vin: vehicle?.vin ?? '',
    brand: vehicle?.brand ?? '',
    model: vehicle?.model ?? '',
    year: vehicle ? String(vehicle.year) : '',
    color: vehicle?.color ?? '',
    type: vehicle?.type ?? '',
    fuelType: vehicle?.fuelType ?? '',
    mileageKm: vehicle ? String(vehicle.mileageKm) : '',
    status: vehicle?.status ?? 'available',
    notes: vehicle?.notes ?? '',
    circulationCardExpiresOn: vehicle?.circulationCardExpiresOn ?? '',
  };
}
