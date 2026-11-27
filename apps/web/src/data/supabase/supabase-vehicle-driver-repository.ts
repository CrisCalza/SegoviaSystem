import type { IsoDate, VehicleDriverAssignment } from '@/domain';
import type { VehicleDriverRepository } from '../types';
import type { DataClient } from './client';
import { translateError } from './error-translator';
import { toVehicleDriver } from './mappers';
import { rowsOf } from './rows';

const newestFirst = (a: VehicleDriverAssignment, b: VehicleDriverAssignment) =>
  b.assignedFrom.localeCompare(a.assignedFrom);

/**
 * public.vehicle_drivers, read-only through the API. Changes only through assign_vehicle_driver
 * and end_vehicle_driver (security definer, vehicles.edit checked inside), with the process 6
 * error codes (invalid_driver, vehicle_out_of_service, invalid_date, already_assigned,
 * no_active_assignment).
 */
export class SupabaseVehicleDriverRepository implements VehicleDriverRepository {
  constructor(private readonly getClient: () => Promise<DataClient>) {}

  async listByVehicle(vehicleId: string): Promise<VehicleDriverAssignment[]> {
    const client = await this.getClient();
    return rowsOf(await client.from('vehicle_drivers').select('*').eq('vehicle_id', vehicleId))
      .map(toVehicleDriver)
      .sort(newestFirst);
  }

  async listCurrentByEmployee(employeeId: string): Promise<VehicleDriverAssignment[]> {
    const client = await this.getClient();
    return rowsOf(
      await client
        .from('vehicle_drivers')
        .select('*')
        .eq('employee_id', employeeId)
        .is('assigned_to', null),
    )
      .map(toVehicleDriver)
      .sort(newestFirst);
  }

  async assign(
    vehicleId: string,
    employeeId: string,
    assignedFrom: IsoDate,
  ): Promise<VehicleDriverAssignment> {
    const client = await this.getClient();
    const { data, error } = await client.rpc('assign_vehicle_driver', {
      p_vehicle_id: vehicleId,
      p_employee_id: employeeId,
      p_assigned_from: assignedFrom,
    });
    if (error) {
      throw translateError(error, {
        entity: 'Vehicle',
        id: vehicleId,
        capability: 'vehicles.edit',
      });
    }
    return toVehicleDriver(data);
  }

  async end(vehicleId: string): Promise<VehicleDriverAssignment> {
    const client = await this.getClient();
    const { data, error } = await client.rpc('end_vehicle_driver', { p_vehicle_id: vehicleId });
    if (error) {
      throw translateError(error, {
        entity: 'Vehicle',
        id: vehicleId,
        capability: 'vehicles.edit',
      });
    }
    return toVehicleDriver(data);
  }
}
