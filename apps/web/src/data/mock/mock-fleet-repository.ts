import type { Fleet, FleetWithStats } from '@/domain';
import {
  FleetHasVehiclesError,
  NotFoundError,
  type CreateFleetInput,
  type FleetRepository,
  type UpdateFleetInput,
} from '../types';
import { clone, newId, nowIso, type MockDatabase } from './mock-database';

const byName = (a: Fleet, b: Fleet) => a.name.localeCompare(b.name, 'es', { numeric: true });

export class MockFleetRepository implements FleetRepository {
  constructor(private readonly db: MockDatabase) {}

  async list(): Promise<Fleet[]> {
    return clone([...this.db.read().fleets].sort(byName));
  }

  async listWithStats(): Promise<FleetWithStats[]> {
    const { fleets, vehicles } = this.db.read();
    const counts = new Map<string, number>();
    for (const v of vehicles) counts.set(v.fleetId, (counts.get(v.fleetId) ?? 0) + 1);
    return clone(
      [...fleets].sort(byName).map((f) => ({ ...f, vehicleCount: counts.get(f.id) ?? 0 })),
    );
  }

  async getById(id: string): Promise<Fleet | null> {
    const fleet = this.db.read().fleets.find((f) => f.id === id);
    return fleet ? clone(fleet) : null;
  }

  async create(input: CreateFleetInput): Promise<Fleet> {
    const now = nowIso();
    const fleet: Fleet = { ...input, id: newId('fleet'), createdAt: now, updatedAt: now };
    this.db.write((t) => {
      t.fleets.push(fleet);
    });
    return clone(fleet);
  }

  async update(id: string, input: UpdateFleetInput): Promise<Fleet> {
    const current = this.db.read().fleets.find((f) => f.id === id);
    if (!current) throw new NotFoundError('Fleet', id);
    const updated: Fleet = { ...current, ...input, id, updatedAt: nowIso() };
    this.db.write((t) => {
      t.fleets = t.fleets.map((f) => (f.id === id ? updated : f));
    });
    return clone(updated);
  }

  /** Mirrors an ON DELETE RESTRICT foreign key: fleets with vehicles cannot be deleted. */
  async remove(id: string): Promise<void> {
    const { fleets, vehicles } = this.db.read();
    if (!fleets.some((f) => f.id === id)) throw new NotFoundError('Fleet', id);
    const vehicleCount = vehicles.filter((v) => v.fleetId === id).length;
    if (vehicleCount > 0) throw new FleetHasVehiclesError(id, vehicleCount);
    this.db.write((t) => {
      t.fleets = t.fleets.filter((f) => f.id !== id);
    });
  }
}
