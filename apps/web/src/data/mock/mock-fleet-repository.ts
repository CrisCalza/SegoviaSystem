import type { Fleet } from '@/domain';
import {
  NotFoundError,
  type CreateFleetInput,
  type FleetRepository,
  type UpdateFleetInput,
} from '../types';
import { clone, newId, nowIso, type MockDatabase } from './mock-database';

export class MockFleetRepository implements FleetRepository {
  constructor(private readonly db: MockDatabase) {}

  async list(): Promise<Fleet[]> {
    return clone([...this.db.read().fleets].sort((a, b) => a.name.localeCompare(b.name, 'es')));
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

  /** Cascades to vehicles and their parts/maintenances, like the future FK constraints. */
  async remove(id: string): Promise<void> {
    if (!this.db.read().fleets.some((f) => f.id === id)) throw new NotFoundError('Fleet', id);
    this.db.write((t) => {
      const vehicleIds = new Set(t.vehicles.filter((v) => v.fleetId === id).map((v) => v.id));
      const partIds = new Set(t.parts.filter((p) => vehicleIds.has(p.vehicleId)).map((p) => p.id));
      t.fleets = t.fleets.filter((f) => f.id !== id);
      t.vehicles = t.vehicles.filter((v) => !vehicleIds.has(v.id));
      t.parts = t.parts.filter((p) => !partIds.has(p.id));
      t.partAttachments = t.partAttachments.filter((a) => !partIds.has(a.partId));
      t.maintenances = t.maintenances.filter((m) => !vehicleIds.has(m.vehicleId));
    });
  }
}
