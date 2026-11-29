import { SessionExpiredError } from '../errors';
import type { DataServices, SampleVehicleControls } from '../types';
import { getDataClient, type DataClient, type SupabaseLike } from './client';
import { translateError } from './error-translator';
import { SupabaseAuthService } from './supabase-auth-service';
import { createSupabaseCatalogs } from './supabase-catalog-repositories';
import { SupabaseEmployeeRepository } from './supabase-employee-repository';
import { SupabaseFileStorage } from './supabase-file-storage';
import { SupabaseFleetRepository } from './supabase-fleet-repository';
import { SupabaseMaintenanceRepository } from './supabase-maintenance-repository';
import { SupabasePartRepository } from './supabase-part-repository';
import {
  SupabaseInventoryRepository,
  SupabasePurchaseRepository,
} from './supabase-purchase-repository';
import {
  SupabaseAuditRepository,
  SupabaseDiagnosisRepository,
  SupabaseMaintenanceTypePartRepository,
  SupabaseWorkOrderRepository,
} from './supabase-workshop-repository';
import { SupabaseSupplierRepository } from './supabase-supplier-repository';
import { SupabaseUserRepository } from './supabase-user-repository';
import { SupabaseVehicleDriverRepository } from './supabase-vehicle-driver-repository';
import { SupabaseVehicleRepository } from './supabase-vehicle-repository';

class SupabaseSampleVehicles implements SampleVehicleControls {
  constructor(
    private readonly getClient: () => Promise<DataClient>,
    private readonly files: SupabaseFileStorage,
  ) {}

  async count(): Promise<number> {
    const client = await this.getClient();
    const { data, error } = await client.rpc('demo_vehicle_count');
    if (error) throw translateError(error, { capability: 'demo.delete' });
    return Number(data ?? 0);
  }

  /** Deletes the sample vehicles; their files go to the queue, drained per vehicle folder. */
  async removeAll(): Promise<number> {
    const client = await this.getClient();
    const samples = await client.from('vehicles').select('id').eq('is_demo', true);
    if (samples.error) throw translateError(samples.error, { capability: 'demo.delete' });
    const { data, error } = await client.rpc('delete_demo_vehicles');
    if (error) throw translateError(error, { capability: 'demo.delete' });
    for (const { id } of samples.data) await this.files.drainDeletions(`${id}/`);
    return Number(data ?? 0);
  }
}

/**
 * Wraps every method of a repository: when a call finds the session expired, the app signs out
 * locally and goes to the login ("Tu sesión expiró"). The error is still thrown to the caller.
 */
function watchSession<T extends object>(target: T, onExpired: () => void): T {
  return new Proxy(target, {
    get(object, key, receiver) {
      const value: unknown = Reflect.get(object, key, receiver);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        const result: unknown = value.apply(object, args);
        if (!(result instanceof Promise)) return result;
        return result.catch((error: unknown) => {
          if (error instanceof SessionExpiredError) onExpired();
          throw error;
        });
      };
    },
  });
}

/**
 * Supabase data mode (VITE_DATA_MODE=supabase, which requires VITE_AUTH_MODE=supabase). One
 * client, the anon key and the user's session; authorization is RLS and the functions of the
 * migrations (has_capability inside). The screens use the same interfaces as the demo layer.
 */
export function createSupabaseServices(
  getClient: () => Promise<DataClient> = getDataClient,
): DataServices {
  // The login and Usuarios see the same client through the small SupabaseLike interface.
  const getAuthClient = () => getClient() as unknown as Promise<SupabaseLike>;
  const auth = new SupabaseAuthService(getAuthClient);
  const files = new SupabaseFileStorage(getClient);
  const expire = () => void auth.expireSession();
  const watch = <T extends object>(target: T) => watchSession(target, expire);
  const catalogs = createSupabaseCatalogs(getClient);
  return {
    mode: 'supabase',
    auth,
    users: watch(new SupabaseUserRepository(getAuthClient)),
    files: watch(files),
    fleets: watch(new SupabaseFleetRepository(getClient)),
    vehicles: watch(new SupabaseVehicleRepository(getClient, files)),
    parts: watch(new SupabasePartRepository(getClient, files)),
    suppliers: watch(new SupabaseSupplierRepository(getClient)),
    purchases: watch(new SupabasePurchaseRepository(getClient, files)),
    inventory: watch(new SupabaseInventoryRepository(getClient)),
    diagnoses: watch(new SupabaseDiagnosisRepository(getClient)),
    workOrders: watch(new SupabaseWorkOrderRepository(getClient)),
    maintenanceTypeParts: watch(new SupabaseMaintenanceTypePartRepository(getClient)),
    audit: watch(new SupabaseAuditRepository(getClient)),
    maintenances: watch(new SupabaseMaintenanceRepository(getClient)),
    employees: watch(new SupabaseEmployeeRepository(getClient)),
    catalogs: {
      vehicleModels: watch(catalogs.vehicleModels),
      partCategories: watch(catalogs.partCategories),
      units: watch(catalogs.units),
      maintenanceTypes: watch(catalogs.maintenanceTypes),
    },
    vehicleDrivers: watch(new SupabaseVehicleDriverRepository(getClient)),
    sampleVehicles: watch(new SupabaseSampleVehicles(getClient, files)),
  };
}
