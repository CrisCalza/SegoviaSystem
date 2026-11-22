import type { Vehicle } from '@/domain';
import {
  NotFoundError,
  type CreateVehicleInput,
  type UpdateVehicleInput,
  type VehicleRepository,
} from '../types';
import { clone, newId, nowIso, type MockDatabase } from './mock-database';

export class MockVehicleRepository implements VehicleRepository {
  constructor(private readonly db: MockDatabase) {}

  async listByFleet(fleetId: string): Promise<Vehicle[]> {
    const rows = this.db.read().vehicles.filter((v) => v.fleetId === fleetId);
    return clone(rows.sort((a, b) => a.plate.localeCompare(b.plate)));
  }

  async getById(id: string): Promise<Vehicle | null> {
    const vehicle = this.db.read().vehicles.find((v) => v.id === id);
    return vehicle ? clone(vehicle) : null;
  }

  async create(input: CreateVehicleInput): Promise<Vehicle> {
    if (!this.db.read().fleets.some((f) => f.id === input.fleetId)) {
      throw new NotFoundError('Fleet', input.fleetId);
    }
    const now = nowIso();
    const vehicle: Vehicle = { ...input, id: newId('veh'), createdAt: now, updatedAt: now };
    this.db.write((t) => {
      t.vehicles.push(vehicle);
    });
    return clone(vehicle);
  }

  async update(id: string, input: UpdateVehicleInput): Promise<Vehicle> {
    const current = this.db.read().vehicles.find((v) => v.id === id);
    if (!current) throw new NotFoundError('Vehicle', id);
    const updated: Vehicle = { ...current, ...input, id, updatedAt: nowIso() };
    this.db.write((t) => {
      t.vehicles = t.vehicles.map((v) => (v.id === id ? updated : v));
    });
    return clone(updated);
  }

  async remove(id: string): Promise<void> {
    if (!this.db.read().vehicles.some((v) => v.id === id)) throw new NotFoundError('Vehicle', id);
    this.db.write((t) => {
      const partIds = new Set(t.parts.filter((p) => p.vehicleId === id).map((p) => p.id));
      t.vehicles = t.vehicles.filter((v) => v.id !== id);
      t.parts = t.parts.filter((p) => p.vehicleId !== id);
      t.partAttachments = t.partAttachments.filter((a) => !partIds.has(a.partId));
      t.maintenances = t.maintenances.filter((m) => m.vehicleId !== id);
    });
  }
}
