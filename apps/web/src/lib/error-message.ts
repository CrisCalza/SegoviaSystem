import {
  AccessDeniedError,
  AuthNetworkError,
  DataNetworkError,
  DuplicateValueError,
  EmailNotConfirmedError,
  FleetHasVehiclesError,
  ForbiddenError,
  InvalidCredentialsError,
  InvalidRoleError,
  LastAdminError,
  MaintenanceNotScheduledError,
  NotFoundError,
  PhotoLimitError,
  RuleError,
  SessionExpiredError,
} from '@/data';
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
  if (error instanceof InvalidCredentialsError) return es.login.invalidCredentials;
  if (error instanceof EmailNotConfirmedError) return es.login.emailNotConfirmed;
  if (error instanceof AuthNetworkError) return es.login.network;
  if (error instanceof AccessDeniedError) {
    return error.reason === 'inactive' ? es.login.deniedInactive : es.login.deniedRole;
  }
  if (error instanceof RuleError) return es.errors.rule[error.code];
  if (error instanceof ForbiddenError) return es.errors.forbidden;
  if (error instanceof LastAdminError) return es.errors.lastAdmin;
  if (error instanceof InvalidRoleError) return es.errors.invalidRole;
  if (error instanceof NotFoundError && error.entity === 'user') return es.errors.userNotFound;
  if (error instanceof NotFoundError) return es.errors.notFound;
  if (error instanceof MaintenanceNotScheduledError) return es.errors.maintenanceNotScheduled;
  if (error instanceof SessionExpiredError) return es.errors.sessionExpired;
  if (error instanceof DataNetworkError) return es.errors.network;
  return es.errors.generic;
}
