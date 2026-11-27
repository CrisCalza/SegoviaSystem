import type { Fleet, FleetWithStats } from '@/domain';
import { FleetHasVehiclesError } from '../errors';
import type { CreateFleetInput, FleetRepository, UpdateFleetInput } from '../types';
import type { TablesUpdate } from '@/types/database';
import type { DataClient } from './client';
import { translateError } from './error-translator';
import { byText, toFleet, toFleetWithStats } from './mappers';
import { changedRow, maybeRow, rowsOf } from './rows';

const byName = (a: Fleet, b: Fleet) => byText(a.name, b.name);

function fleetColumns(input: Partial<CreateFleetInput>): TablesUpdate<'fleets'> {
  const row: TablesUpdate<'fleets'> = {};
  if (input.name !== undefined) row.name = input.name.trim();
  if (input.ownerName !== undefined) row.owner_name = input.ownerName.trim();
  if (input.description !== undefined) row.description = input.description?.trim() || null;
  return row;
}

/** public.fleets and the view fleets_with_stats (real vehicle count). */
export class SupabaseFleetRepository implements FleetRepository {
  constructor(private readonly getClient: () => Promise<DataClient>) {}

  async list(): Promise<Fleet[]> {
    const client = await this.getClient();
    return rowsOf(await client.from('fleets').select('*'))
      .map(toFleet)
      .sort(byName);
  }

  async listWithStats(): Promise<FleetWithStats[]> {
    const client = await this.getClient();
    return rowsOf(await client.from('fleets_with_stats').select('*'))
      .map(toFleetWithStats)
      .sort(byName);
  }

  async getById(id: string): Promise<Fleet | null> {
    const client = await this.getClient();
    const row = maybeRow(await client.from('fleets').select('*').eq('id', id).maybeSingle());
    return row ? toFleet(row) : null;
  }

  async create(input: CreateFleetInput): Promise<Fleet> {
    const client = await this.getClient();
    const result = await client
      .from('fleets')
      .insert({
        name: input.name.trim(),
        owner_name: input.ownerName.trim(),
        ...fleetColumns(input),
      })
      .select('*');
    return toFleet(rowsOf(result, { capability: 'fleets.manage' })[0]);
  }

  async update(id: string, input: UpdateFleetInput): Promise<Fleet> {
    const client = await this.getClient();
    const result = await client.from('fleets').update(fleetColumns(input)).eq('id', id).select('*');
    return toFleet(
      await changedRow(client, result, {
        table: 'fleets',
        id,
        entity: 'Fleet',
        capability: 'fleets.manage',
      }),
    );
  }

  /** vehicles.fleet_id is ON DELETE RESTRICT: 23503 means the fleet still has vehicles. */
  async remove(id: string): Promise<void> {
    const client = await this.getClient();
    const result = await client.from('fleets').delete().eq('id', id).select('id');
    if (result.error?.code === '23503') {
      const stats = await client
        .from('fleets_with_stats')
        .select('vehicle_count')
        .eq('id', id)
        .maybeSingle();
      throw new FleetHasVehiclesError(id, Number(stats.data?.vehicle_count ?? 0));
    }
    if (result.error) throw translateError(result.error, { capability: 'fleets.manage' });
    await changedRow(client, result, {
      table: 'fleets',
      id,
      entity: 'Fleet',
      capability: 'fleets.manage',
    });
  }
}
