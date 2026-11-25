import { describe, expect, it } from 'vitest';
import { assignDriverError } from '@/domain';
import { addDays, todayIso } from '@/lib/calendar';
import { createSeedData } from '../seed';
import { ForbiddenError, NotFoundError, RuleError } from '../errors';
import { testFileStorage, testServices } from './test-utils';

/**
 * Phase A on the demo data layer: process 6 (driver assignments) acceptance criteria, employees,
 * catalogs and the fleet move, with the same rules and error codes as the database.
 */

const services = () => testServices().services;
const guarded = (email: string) =>
  testServices(testFileStorage(), { signedInAs: email, guarded: true }).services;

async function ruleCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof RuleError) return error.code;
    throw error;
  }
  return 'no error';
}

const today = todayIso();

describe('sample data (docs/spec/05-plan-de-migracion.md)', () => {
  const seed = createSeedData();
  it('has 12 employees (1 administrator, 2 buyers, 3 mechanics, 6 drivers) with supervisors', () => {
    const count = (role: string) => seed.employees.filter((e) => e.roleId === `erole-${role}`);
    expect(seed.employees).toHaveLength(12);
    expect(count('administrator')).toHaveLength(1);
    expect(count('buyer')).toHaveLength(2);
    expect(count('mechanic')).toHaveLength(3);
    expect(count('driver')).toHaveLength(6);
    expect(seed.employees.filter((e) => e.supervisorId === null)).toHaveLength(1);
  });

  it('has 6 vehicle models used by the 25 vehicles, 8 categories, 6 units and 4 maintenance types', () => {
    expect(seed.vehicleModels).toHaveLength(6);
    expect(seed.vehicles).toHaveLength(25);
    const ids = new Set(seed.vehicleModels.map((m) => m.id));
    expect(seed.vehicles.every((v) => ids.has(v.modelId))).toBe(true);
    expect(new Set(seed.vehicles.map((v) => v.modelId)).size).toBe(6);
    expect(seed.partCategories).toHaveLength(8);
    expect(seed.units).toHaveLength(6);
    expect(seed.maintenanceTypes).toHaveLength(4);
  });

  it('assignments never overlap, use drivers only and leave out-of-service vehicles without one', () => {
    const drivers = new Set(
      seed.employees.filter((e) => e.roleId === 'erole-driver').map((e) => e.id),
    );
    for (const v of seed.vehicles) {
      const rows = seed.vehicleDrivers
        .filter((d) => d.vehicleId === v.id)
        .sort((a, b) => a.assignedFrom.localeCompare(b.assignedFrom));
      for (const [i, row] of rows.entries()) {
        expect(drivers.has(row.employeeId)).toBe(true);
        const next = rows[i + 1];
        if (next) expect(row.assignedTo !== null && row.assignedTo < next.assignedFrom).toBe(true);
      }
      expect(rows.filter((r) => r.assignedTo === null).length).toBeLessThanOrEqual(1);
      if (v.status === 'out_of_service')
        expect(rows.every((r) => r.assignedTo !== null)).toBe(true);
    }
  });
});

describe('process 6: driver assignments', () => {
  it('assigning a driver to a vehicle that has one closes the previous assignment the day before', async () => {
    const s = services();
    const [current] = (await s.vehicleDrivers.listByVehicle('veh-1-01')).filter(
      (a) => a.assignedTo === null,
    );
    expect(current).toBeDefined();
    const other = current?.employeeId === 'emp-08' ? 'emp-09' : 'emp-08';
    const created = await s.vehicleDrivers.assign('veh-1-01', other, today);
    const history = await s.vehicleDrivers.listByVehicle('veh-1-01');
    expect(history[0]).toEqual(created);
    expect(history.find((a) => a.id === current?.id)?.assignedTo).toBe(addDays(today, -1));
    expect(history.filter((a) => a.assignedTo === null)).toHaveLength(1);
  });

  it('an employee who is not an active driver cannot be assigned (invalid_driver)', async () => {
    const s = services();
    expect(await ruleCode(s.vehicleDrivers.assign('veh-1-19', 'emp-04', today))).toBe(
      'invalid_driver',
    );
    expect(await ruleCode(s.vehicleDrivers.assign('veh-1-19', 'emp-12', today))).toBe(
      'invalid_driver',
    );
  });

  it('refuses out-of-service vehicles, future dates and dates not after the latest assignment', async () => {
    const s = services();
    const oos = createSeedData().vehicles.find((v) => v.status === 'out_of_service');
    expect(await ruleCode(s.vehicleDrivers.assign(oos?.id ?? '', 'emp-07', today))).toBe(
      'vehicle_out_of_service',
    );
    expect(await ruleCode(s.vehicleDrivers.assign('veh-1-19', 'emp-07', addDays(today, 1)))).toBe(
      'invalid_date',
    );
    const [latest] = await s.vehicleDrivers.listByVehicle('veh-1-01');
    expect(
      await ruleCode(s.vehicleDrivers.assign('veh-1-01', 'emp-11', latest?.assignedFrom ?? today)),
    ).toBe('invalid_date');
  });

  it('the current driver cannot be assigned again (already_assigned)', async () => {
    const s = services();
    const [latest] = await s.vehicleDrivers.listByVehicle('veh-1-01');
    expect(
      await ruleCode(s.vehicleDrivers.assign('veh-1-01', latest?.employeeId ?? '', today)),
    ).toBe('already_assigned');
  });

  it('a driver can have two current vehicles', async () => {
    const s = services();
    await s.vehicleDrivers.assign('veh-1-19', 'emp-07', today);
    await s.vehicleDrivers.assign('veh-2-06', 'emp-07', today);
    const current = await s.vehicleDrivers.listCurrentByEmployee('emp-07');
    expect(current.map((a) => a.vehicleId)).toEqual(
      expect.arrayContaining(['veh-1-19', 'veh-2-06']),
    );
    expect(current.length).toBeGreaterThanOrEqual(2);
  });

  it('the history shows every assignment with its dates, newest first', async () => {
    const s = services();
    // veh-1-01: a closed assignment (emp-12) and the current one (emp-07) in the sample data.
    await s.vehicleDrivers.assign('veh-1-01', 'emp-10', today);
    const history = await s.vehicleDrivers.listByVehicle('veh-1-01');
    expect(history.map((a) => a.employeeId)).toEqual(['emp-10', 'emp-07', 'emp-12']);
    expect(history.map((a) => a.assignedTo === null)).toEqual([true, false, false]);
    for (const a of history) expect(a.assignedFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const starts = history.map((a) => a.assignedFrom);
    expect(starts).toEqual([...starts].sort().reverse());
  });

  it('two overlapping assignments are impossible: every rule the database checks is checked here', () => {
    const history = [{ employeeId: 'a', assignedFrom: '2026-01-01', assignedTo: null }];
    const base = {
      history,
      vehicleStatus: 'available' as const,
      isActiveDriver: true,
      employeeId: 'b',
      today: '2026-06-01',
    };
    expect(assignDriverError({ ...base, assignedFrom: '2025-12-31' })).toBe('invalid_date');
    expect(assignDriverError({ ...base, assignedFrom: '2026-01-01' })).toBe('invalid_date');
    expect(assignDriverError({ ...base, assignedFrom: '2026-01-02' })).toBeNull();
    const closed = [{ employeeId: 'a', assignedFrom: '2026-01-01', assignedTo: '2026-03-01' }];
    expect(assignDriverError({ ...base, history: closed, assignedFrom: '2026-03-01' })).toBe(
      'invalid_date',
    );
    expect(assignDriverError({ ...base, history: closed, assignedFrom: '2026-03-02' })).toBeNull();
  });

  it('Terminar asignación sets assignedTo to today; without a current one: no_active_assignment', async () => {
    const s = services();
    const ended = await s.vehicleDrivers.end('veh-1-01');
    expect(ended.assignedTo).toBe(today);
    expect(await ruleCode(s.vehicleDrivers.end('veh-1-01'))).toBe('no_active_assignment');
    // Ended today: a new assignment can start tomorrow at the earliest, so not today.
    expect(await ruleCode(s.vehicleDrivers.assign('veh-1-01', 'emp-07', today))).toBe(
      'invalid_date',
    );
  });

  it('only vehicles.edit (Admin, Jefatura) assigns and ends', async () => {
    const operario = guarded('operario@demo.segovia');
    expect(await operario.vehicleDrivers.listByVehicle('veh-1-01')).not.toHaveLength(0);
    await expect(
      operario.vehicleDrivers.assign('veh-1-19', 'emp-07', today),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(operario.vehicleDrivers.end('veh-1-01')).rejects.toBeInstanceOf(ForbiddenError);
    const jefatura = guarded('jefatura@demo.segovia');
    await jefatura.vehicleDrivers.assign('veh-1-19', 'emp-07', today);
    await jefatura.vehicleDrivers.end('veh-1-19');
  });
});

describe('moving vehicles to another fleet', () => {
  it('moves every selected vehicle, or none when one is missing or the fleet does not exist', async () => {
    const s = services();
    await s.vehicles.moveToFleet(['veh-1-01', 'veh-1-02'], 'fleet-2');
    expect((await s.vehicles.getById('veh-1-01'))?.fleetId).toBe('fleet-2');
    expect((await s.vehicles.getById('veh-1-02'))?.fleetId).toBe('fleet-2');
    await expect(s.vehicles.moveToFleet(['veh-1-03', 'nope'], 'fleet-2')).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect((await s.vehicles.getById('veh-1-03'))?.fleetId).toBe('fleet-1');
    await expect(s.vehicles.moveToFleet(['veh-1-03'], 'nope')).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('needs vehicles.edit', async () => {
    await expect(
      guarded('operario@demo.segovia').vehicles.moveToFleet(['veh-1-01'], 'fleet-2'),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('employees', () => {
  it('reads the brand and the role code joined, as the database does', async () => {
    const s = services();
    expect(await s.vehicles.getById('veh-1-01')).toMatchObject({
      modelId: expect.stringMatching(/^vmodel-/),
      brand: expect.any(String),
      model: expect.any(String),
    });
    expect((await s.employees.getById('emp-07'))?.roleCode).toBe('driver');
  });

  it('refuses a supervisor that would form a cycle (supervisor_cycle)', async () => {
    const s = services();
    expect(await ruleCode(s.employees.update('emp-04', { supervisorId: 'emp-04' }))).toBe(
      'supervisor_cycle',
    );
    expect(await ruleCode(s.employees.update('emp-01', { supervisorId: 'emp-05' }))).toBe(
      'supervisor_cycle',
    );
    await s.employees.update('emp-05', { supervisorId: 'emp-01' });
  });

  it('an employee with assignments is not deleted (in_use); deleting a supervisor frees the team', async () => {
    const s = services();
    expect(await ruleCode(s.employees.remove('emp-07'))).toBe('in_use');
    await s.employees.remove('emp-04');
    expect((await s.employees.getById('emp-05'))?.supervisorId).toBeNull();
  });

  it('links an app account once (account_taken); only users.manage may link', async () => {
    const s = services();
    await s.employees.linkAccount('emp-01', 'user-x');
    expect(await ruleCode(s.employees.linkAccount('emp-02', 'user-x'))).toBe('account_taken');
    const jefatura = guarded('jefatura@demo.segovia');
    await jefatura.employees.update('emp-02', { phone: '0000-1111' });
    await expect(jefatura.employees.linkAccount('emp-02', 'user-y')).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    const operario = guarded('operario@demo.segovia');
    expect(await operario.employees.list()).toHaveLength(12);
    await expect(
      operario.employees.create({
        fullName: 'X',
        phone: null,
        roleId: 'erole-buyer',
        supervisorId: null,
        isActive: true,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('catalogs', () => {
  it('names are unique ignoring case (duplicate); a model in use is not deleted (in_use)', async () => {
    const s = services();
    expect(await ruleCode(s.catalogs.vehicleModels.create({ brand: 'ISUZU', model: 'npr' }))).toBe(
      'duplicate',
    );
    expect(await ruleCode(s.catalogs.partCategories.create({ name: 'filtros' }))).toBe('duplicate');
    expect(await ruleCode(s.catalogs.vehicleModels.remove('vmodel-1'))).toBe('in_use');
    const free = await s.catalogs.vehicleModels.create({ brand: 'Hino', model: 'Nuevo' });
    expect(
      (await s.catalogs.vehicleModels.list()).find((m) => m.id === free.id)?.vehicleCount,
    ).toBe(0);
    await s.catalogs.vehicleModels.remove(free.id);
  });

  it('maintenance types can be deactivated; only catalogs.manage writes', async () => {
    const s = services();
    const [type] = await s.catalogs.maintenanceTypes.list();
    const updated = await s.catalogs.maintenanceTypes.update(type?.id ?? '', { isActive: false });
    expect(updated.isActive).toBe(false);
    const operario = guarded('operario@demo.segovia');
    expect(await operario.catalogs.units.list()).toHaveLength(6);
    await expect(operario.catalogs.units.create({ code: 'x', name: 'X' })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await guarded('jefatura@demo.segovia').catalogs.units.create({ code: 'x', name: 'X' });
  });
});
