import { z } from 'zod';
import type { Maintenance } from '@/domain';
import { NotFoundError } from '../errors';
import type {
  CompleteMaintenanceInput,
  CompleteMaintenanceOptions,
  CompleteMaintenanceResult,
  CreateMaintenanceInput,
  MaintenanceRepository,
  UpdateMaintenanceInput,
} from '../types';
import type { DataClient } from './client';
import { translateError } from './error-translator';
import { maintenanceColumns, toMaintenance } from './mappers';
import { changedRow, maybeRow, rowsOf } from './rows';

const byScheduledOn = (a: Maintenance, b: Maintenance) =>
  a.scheduledOn.localeCompare(b.scheduledOn);

/** What complete_maintenance returns. */
const completeResult = z.object({
  maintenance_id: z.string(),
  next_id: z.string().nullable(),
  odometer: z.object({ previous_km: z.coerce.number(), new_km: z.coerce.number() }).nullable(),
});

/**
 * public.maintenances. Editing or cancelling one that is not scheduled is refused by the trigger
 * maintenances_only_scheduled_change (maintenance_not_scheduled). Completing goes through
 * complete_maintenance, which also creates the next occurrence and raises the odometer, all in
 * one transaction; the adapter reads back both rows to return them.
 */
export class SupabaseMaintenanceRepository implements MaintenanceRepository {
  constructor(private readonly getClient: () => Promise<DataClient>) {}

  async listByVehicle(vehicleId: string): Promise<Maintenance[]> {
    const client = await this.getClient();
    return rowsOf(await client.from('maintenances').select('*').eq('vehicle_id', vehicleId))
      .map(toMaintenance)
      .sort(byScheduledOn);
  }

  async listScheduled(): Promise<Maintenance[]> {
    const client = await this.getClient();
    return rowsOf(await client.from('maintenances').select('*').eq('status', 'scheduled'))
      .map(toMaintenance)
      .sort(byScheduledOn);
  }

  async getById(id: string): Promise<Maintenance | null> {
    const client = await this.getClient();
    const row = maybeRow(await client.from('maintenances').select('*').eq('id', id).maybeSingle());
    return row ? toMaintenance(row) : null;
  }

  async create(input: CreateMaintenanceInput): Promise<Maintenance> {
    const client = await this.getClient();
    const result = await client
      .from('maintenances')
      .insert({
        ...maintenanceColumns(input),
        vehicle_id: input.vehicleId,
        title: input.title,
        scheduled_on: input.scheduledOn,
        status: 'scheduled',
      })
      .select('*');
    return toMaintenance(
      rowsOf(result, {
        entity: 'Vehicle',
        id: input.vehicleId,
        capability: 'maintenances.create',
      })[0],
    );
  }

  async update(id: string, input: UpdateMaintenanceInput): Promise<Maintenance> {
    const client = await this.getClient();
    const result = await client
      .from('maintenances')
      .update(maintenanceColumns(input))
      .eq('id', id)
      .select('*');
    return toMaintenance(await changedRow(client, result, this.where(id, 'maintenances.edit')));
  }

  async complete(
    id: string,
    input: CompleteMaintenanceInput,
    options: CompleteMaintenanceOptions,
  ): Promise<CompleteMaintenanceResult> {
    const client = await this.getClient();
    const { data, error } = await client.rpc('complete_maintenance', {
      p_maintenance_id: id,
      // Calendar dates travel as YYYY-MM-DD computed in El Salvador (lib/calendar.ts).
      p_completed_on: input.completedOn,
      ...(input.mileageKm !== null && { p_mileage_km: input.mileageKm }),
      ...(input.costUsd !== null && { p_cost: input.costUsd }),
      ...(input.completionNotes !== null && { p_notes: input.completionNotes }),
      ...(options.nextScheduledOn !== null && { p_next_scheduled_on: options.nextScheduledOn }),
    });
    if (error) throw translateError(error, { id, capability: 'maintenances.edit' });
    const result = completeResult.parse(data);
    const maintenance = await this.getById(result.maintenance_id);
    if (!maintenance) throw new NotFoundError('Maintenance', id);
    const next = result.next_id ? await this.getById(result.next_id) : null;
    return {
      maintenance,
      next,
      odometer: result.odometer
        ? { previousKm: result.odometer.previous_km, newKm: result.odometer.new_km }
        : null,
    };
  }

  async cancel(id: string): Promise<Maintenance> {
    const client = await this.getClient();
    const result = await client
      .from('maintenances')
      .update({ status: 'cancelled' })
      .eq('id', id)
      .select('*');
    return toMaintenance(await changedRow(client, result, this.where(id, 'maintenances.edit')));
  }

  async remove(id: string): Promise<void> {
    const client = await this.getClient();
    const result = await client.from('maintenances').delete().eq('id', id).select('id');
    await changedRow(client, result, this.where(id, 'maintenances.delete'));
  }

  private where(id: string, capability: 'maintenances.edit' | 'maintenances.delete') {
    return { table: 'maintenances' as const, id, entity: 'Maintenance', capability };
  }
}
