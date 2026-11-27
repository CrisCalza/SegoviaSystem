import { beforeEach, describe, expect, it } from 'vitest';
import { getMaintenanceState } from '@/features/maintenances/dates';
import { todayIso } from '@/lib/calendar';
import { createSeedData } from '../seed';
import { MaintenanceNotScheduledError, NotFoundError, type CreateMaintenanceInput } from '../types';
import { makeFile, testServices } from './test-utils';

/** A completion date that is never in the future (complete_maintenance refuses those). */
const DONE_ON = todayIso();

const input = (overrides: Partial<CreateMaintenanceInput> = {}): CreateMaintenanceInput => ({
  vehicleId: 'veh-2-01',
  title: 'Cambio de aceite y filtros',
  description: null,
  scheduledOn: '2026-12-01',
  recurrence: { unit: 'months', every: 3 },
  notes: 'Llevar al taller central',
  ...overrides,
});

describe('maintenance seed', () => {
  const now = new Date('2026-11-23T15:00:00Z');
  const today = todayIso(now);
  const seed = createSeedData(now);
  const fleetOf = new Map(seed.vehicles.map((v) => [v.id, v.fleetId]));

  function vehiclesWith(state: string, fleetId: string) {
    return new Set(
      seed.maintenances
        .filter((m) => fleetOf.get(m.vehicleId) === fleetId)
        .filter((m) => getMaintenanceState(m, today) === state)
        .map((m) => m.vehicleId),
    ).size;
  }

  it('fleet 1 has 2 vehicles overdue, 3 due within 15 days and the rest later', () => {
    expect(vehiclesWith('overdue', 'fleet-1')).toBe(2);
    expect(vehiclesWith('due_soon', 'fleet-1')).toBe(3);
    expect(vehiclesWith('upcoming', 'fleet-1')).toBeGreaterThan(5);
  });

  it('fleet 2 is up to date', () => {
    expect(vehiclesWith('overdue', 'fleet-2')).toBe(0);
    expect(vehiclesWith('due_soon', 'fleet-2')).toBe(0);
    expect(vehiclesWith('upcoming', 'fleet-2')).toBe(6);
  });

  it('has history, a cancelled one, and both repeating and one-off maintenances', () => {
    const done = seed.maintenances.filter((m) => m.status === 'completed');
    expect(done.length).toBeGreaterThan(10);
    expect(done.every((m) => m.completedOn !== null && m.completedOn <= today)).toBe(true);
    expect(seed.maintenances.some((m) => m.status === 'cancelled')).toBe(true);
    const scheduled = seed.maintenances.filter((m) => m.status === 'scheduled');
    expect(scheduled.some((m) => m.recurrence === null)).toBe(true);
    expect(scheduled.some((m) => m.recurrence?.every === 3)).toBe(true);
    // Each vehicle has exactly one scheduled maintenance.
    expect(new Set(scheduled.map((m) => m.vehicleId)).size).toBe(scheduled.length);
  });
});

describe('MockMaintenanceRepository', () => {
  beforeEach(() => localStorage.clear());

  it('creates, edits, lists and deletes', async () => {
    const { maintenances } = testServices().services;
    const created = await maintenances.create(input());
    expect(created).toMatchObject({
      status: 'scheduled',
      completedOn: null,
      recurrence: { every: 3 },
    });
    expect(created.seriesId).toMatch(/^series-/);

    const edited = await maintenances.update(created.id, {
      scheduledOn: '2026-12-05',
      recurrence: null,
    });
    expect(edited).toMatchObject({ scheduledOn: '2026-12-05', recurrence: null });
    expect(await maintenances.listByVehicle('veh-2-01')).toContainEqual(edited);
    expect((await maintenances.listScheduled()).every((m) => m.status === 'scheduled')).toBe(true);

    await maintenances.remove(created.id);
    expect(await maintenances.getById(created.id)).toBeNull();
    await expect(maintenances.create(input({ vehicleId: 'nope' }))).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('completes a repeating maintenance: next occurrence + higher odometer', async () => {
    const { maintenances, vehicles } = testServices().services;
    const vehicle = (await vehicles.getById('veh-2-01'))!;
    const created = await maintenances.create(input());

    const result = await maintenances.complete(
      created.id,
      {
        completedOn: DONE_ON,
        mileageKm: vehicle.mileageKm + 1200,
        costUsd: 120.5,
        completionNotes: 'OK',
      },
      { nextScheduledOn: '2027-02-28' },
    );

    expect(result.maintenance).toMatchObject({
      status: 'completed',
      completedOn: DONE_ON,
      costUsd: 120.5,
    });
    expect(result.next).toMatchObject({
      status: 'scheduled',
      scheduledOn: '2027-02-28',
      title: created.title,
      recurrence: { unit: 'months', every: 3 },
      seriesId: created.seriesId,
      notes: null, // notes are not copied
    });
    expect(result.odometer).toEqual({
      previousKm: vehicle.mileageKm,
      newKm: vehicle.mileageKm + 1200,
    });
    expect((await vehicles.getById('veh-2-01'))?.mileageKm).toBe(vehicle.mileageKm + 1200);
  });

  it('completes a one-off maintenance without next, and keeps a higher odometer', async () => {
    const { maintenances, vehicles } = testServices().services;
    const vehicle = (await vehicles.getById('veh-2-01'))!;
    const created = await maintenances.create(input({ recurrence: null }));
    const result = await maintenances.complete(
      created.id,
      {
        completedOn: DONE_ON,
        mileageKm: vehicle.mileageKm - 10,
        costUsd: null,
        completionNotes: null,
      },
      { nextScheduledOn: '2027-02-28' }, // ignored: does not repeat
    );
    expect(result.next).toBeNull();
    expect(result.odometer).toBeNull();
    expect((await vehicles.getById('veh-2-01'))?.mileageKm).toBe(vehicle.mileageKm);
  });

  it('cancel ends the series; done or cancelled ones cannot be edited, completed or cancelled', async () => {
    const { maintenances } = testServices().services;
    const created = await maintenances.create(input());
    const cancelled = await maintenances.cancel(created.id);
    expect(cancelled.status).toBe('cancelled');
    expect(
      (await maintenances.listByVehicle('veh-2-01')).filter((m) => m.seriesId === created.seriesId),
    ).toHaveLength(1);

    await expect(maintenances.update(created.id, { title: 'x' })).rejects.toBeInstanceOf(
      MaintenanceNotScheduledError,
    );
    await expect(maintenances.cancel(created.id)).rejects.toBeInstanceOf(
      MaintenanceNotScheduledError,
    );
    await expect(
      maintenances.complete(
        created.id,
        { completedOn: DONE_ON, mileageKm: null, costUsd: null, completionNotes: null },
        { nextScheduledOn: null },
      ),
    ).rejects.toBeInstanceOf(MaintenanceNotScheduledError);
    // But they can be deleted.
    await maintenances.remove(created.id);
    expect(await maintenances.getById(created.id)).toBeNull();
  });

  it('deleting a vehicle deletes its maintenances (and keeps the others)', async () => {
    const { services } = testServices();
    const { vehicles, maintenances } = services;
    await vehicles.setCirculationCard('veh-1-02', makeFile('t.png', 'image/png', 4));
    const own = await maintenances.listByVehicle('veh-1-02');
    const others = (await maintenances.listByVehicle('veh-1-03')).length;
    expect(own.length).toBeGreaterThan(0);

    await vehicles.remove('veh-1-02');
    expect(await maintenances.listByVehicle('veh-1-02')).toEqual([]);
    for (const m of own) expect(await maintenances.getById(m.id)).toBeNull();
    expect((await maintenances.listScheduled()).some((m) => m.vehicleId === 'veh-1-02')).toBe(
      false,
    );
    expect(await maintenances.listByVehicle('veh-1-03')).toHaveLength(others);
  });
});
