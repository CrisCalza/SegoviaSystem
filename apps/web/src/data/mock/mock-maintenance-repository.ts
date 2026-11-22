import type { Maintenance } from '@/domain';
import {
  NotFoundError,
  type CreateMaintenanceInput,
  type MaintenanceRepository,
  type UpdateMaintenanceInput,
} from '../types';
import { clone, newId, nowIso, type MockDatabase } from './mock-database';

export class MockMaintenanceRepository implements MaintenanceRepository {
  constructor(private readonly db: MockDatabase) {}

  async listByVehicle(vehicleId: string): Promise<Maintenance[]> {
    const rows = this.db.read().maintenances.filter((m) => m.vehicleId === vehicleId);
    return clone(rows.sort((a, b) => b.scheduledOn.localeCompare(a.scheduledOn)));
  }

  async getById(id: string): Promise<Maintenance | null> {
    const item = this.db.read().maintenances.find((m) => m.id === id);
    return item ? clone(item) : null;
  }

  async create(input: CreateMaintenanceInput): Promise<Maintenance> {
    if (!this.db.read().vehicles.some((v) => v.id === input.vehicleId)) {
      throw new NotFoundError('Vehicle', input.vehicleId);
    }
    const now = nowIso();
    const item: Maintenance = { ...input, id: newId('mnt'), createdAt: now, updatedAt: now };
    this.db.write((t) => {
      t.maintenances.push(item);
    });
    return clone(item);
  }

  async update(id: string, input: UpdateMaintenanceInput): Promise<Maintenance> {
    const current = this.db.read().maintenances.find((m) => m.id === id);
    if (!current) throw new NotFoundError('Maintenance', id);
    const updated: Maintenance = { ...current, ...input, id, updatedAt: nowIso() };
    this.db.write((t) => {
      t.maintenances = t.maintenances.map((m) => (m.id === id ? updated : m));
    });
    return clone(updated);
  }

  async remove(id: string): Promise<void> {
    if (!this.db.read().maintenances.some((m) => m.id === id)) {
      throw new NotFoundError('Maintenance', id);
    }
    this.db.write((t) => {
      t.maintenances = t.maintenances.filter((m) => m.id !== id);
    });
  }
}
