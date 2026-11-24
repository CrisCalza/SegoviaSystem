import { DuplicateValueError, FleetHasVehiclesError, PhotoLimitError } from '@/data';
import { es } from '@/i18n/es';

/** User-facing Spanish message for any error coming from the data layer. */
export function errorMessage(error: unknown): string {
  if (error instanceof DuplicateValueError) {
    return error.field === 'plate'
      ? es.validation.plateTaken(error.value)
      : es.validation.internalCodeTaken(error.value);
  }
  if (error instanceof FleetHasVehiclesError) {
    return es.fleets.delete.blockedMessage('La flota', error.vehicleCount);
  }
  if (error instanceof PhotoLimitError) {
    return es.vehiclePhotos.limitReached(error.max);
  }
  return es.errors.generic;
}
