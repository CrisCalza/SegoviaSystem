import type { Maintenance } from '@/domain';
import { todayIso } from '@/lib/calendar';
import type { VehicleRow } from '../seed';
import {
  MaintenanceNotScheduledError,
  NotFoundError,
  RuleError,
  type CompleteMaintenanceInput,
  type CompleteMaintenanceOptions,
  type CompleteMaintenanceResult,
  type CreateMaintenanceInput,
  type MaintenanceRepository,
  type UpdateMaintenanceInput,
} from '../types';
import { clone, newId, nowIso, type MockDatabase } from './mock-database';

export class MockMaintenanceRepository implements MaintenanceRepository {
  constructor(
    private readonly db: MockDatabase,
    /** Clock for "today" in El Salvador (tests pin it). */
    private readonly now: () => Date = () => new Date(),
  ) {}

  async listByVehicle(vehicleId: string): Promise<Maintenance[]> {
    const rows = this.db.read().maintenances.filter((m) => m.vehicleId === vehicleId);
    return clone(rows.sort((a, b) => a.scheduledOn.localeCompare(b.scheduledOn)));
  }

  async listScheduled(): Promise<Maintenance[]> {
    const rows = this.db.read().maintenances.filter((m) => m.status === 'scheduled');
    return clone(rows.sort((a, b) => a.scheduledOn.localeCompare(b.scheduledOn)));
  }

  async getById(id: string): Promise<Maintenance | null> {
    const item = this.db.read().maintenances.find((m) => m.id === id);
    return item ? clone(item) : null;
  }

  async create(input: CreateMaintenanceInput): Promise<Maintenance> {
    this.requireVehicle(input.vehicleId);
    const item = this.newScheduled(input, newId('series'));
    this.db.write((t) => {
      t.maintenances.push(item);
    });
    return clone(item);
  }

  async update(id: string, input: UpdateMaintenanceInput): Promise<Maintenance> {
    const current = this.requireScheduled(id);
    const updated: Maintenance = { ...current, ...input, id, updatedAt: nowIso() };
    this.replace(updated);
    return clone(updated);
  }

  async complete(
    id: string,
    input: CompleteMaintenanceInput,
    options: CompleteMaintenanceOptions,
  ): Promise<CompleteMaintenanceResult> {
    // Same order as complete_maintenance: the date first, then the maintenance.
    if (!input.completedOn) throw new RuleError('completed_on_required');
    if (input.completedOn > todayIso(this.now())) throw new RuleError('completed_on_in_future');
    const current = this.requireScheduled(id);
    const vehicle = this.requireVehicle(current.vehicleId);
    const now = nowIso();

    const done: Maintenance = { ...current, ...input, status: 'completed', updatedAt: now };
    const next =
      current.recurrence && options.nextScheduledOn
        ? this.newScheduled(
            {
              vehicleId: current.vehicleId,
              title: current.title,
              description: current.description,
              recurrence: current.recurrence,
              scheduledOn: options.nextScheduledOn,
              // Notes belong to one occurrence; they are not copied.
              notes: null,
              maintenanceTypeId: current.maintenanceTypeId,
            },
            current.seriesId,
          )
        : null;
    const odometer =
      input.mileageKm !== null && input.mileageKm > vehicle.mileageKm
        ? { previousKm: vehicle.mileageKm, newKm: input.mileageKm }
        : null;

    // One write: all or nothing.
    this.db.write((t) => {
      t.maintenances = t.maintenances.map((m) => (m.id === id ? done : m));
      if (next) t.maintenances.push(next);
      if (odometer) {
        t.vehicles = t.vehicles.map((v) =>
          v.id === vehicle.id ? { ...v, mileageKm: odometer.newKm, updatedAt: now } : v,
        );
      }
    });
    return clone({ maintenance: done, next, odometer });
  }

  async cancel(id: string): Promise<Maintenance> {
    const current = this.requireScheduled(id);
    const cancelled: Maintenance = { ...current, status: 'cancelled', updatedAt: nowIso() };
    this.replace(cancelled);
    return clone(cancelled);
  }

  async remove(id: string): Promise<void> {
    if (!this.db.read().maintenances.some((m) => m.id === id)) {
      throw new NotFoundError('Maintenance', id);
    }
    this.db.write((t) => {
      t.maintenances = t.maintenances.filter((m) => m.id !== id);
    });
  }

  private newScheduled(input: CreateMaintenanceInput, seriesId: string): Maintenance {
    const now = nowIso();
    return {
      ...input,
      maintenanceTypeId: input.maintenanceTypeId ?? null,
      id: newId('mnt'),
      seriesId,
      status: 'scheduled',
      completedOn: null,
      mileageKm: null,
      costUsd: null,
      completionNotes: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  private replace(item: Maintenance): void {
    this.db.write((t) => {
      t.maintenances = t.maintenances.map((m) => (m.id === item.id ? item : m));
    });
  }

  private requireScheduled(id: string): Maintenance {
    const item = this.db.read().maintenances.find((m) => m.id === id);
    if (!item) throw new NotFoundError('Maintenance', id);
    if (item.status !== 'scheduled') throw new MaintenanceNotScheduledError(id);
    return item;
  }

  private requireVehicle(id: string): VehicleRow {
    const vehicle = this.db.read().vehicles.find((v) => v.id === id);
    if (!vehicle) throw new NotFoundError('Vehicle', id);
    return vehicle;
  }
}
