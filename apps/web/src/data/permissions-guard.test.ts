import { describe, expect, it } from 'vitest';
import { ForbiddenError, LastAdminError } from './errors';
import { makeFile, testFileStorage, testServices } from './mock/test-utils';

const as = (email: string | null) =>
  testServices(testFileStorage(), { signedInAs: email, guarded: true }).services;

describe('permission matrix on the demo data layer', () => {
  it('Operario: reads, uploads, creates and edits parts and maintenances; deletes nothing', async () => {
    const s = as('operario@demo.segovia');
    expect(await s.fleets.list()).toHaveLength(2);
    await s.vehicles.setCirculationCard('veh-1-05', makeFile('c.png', 'image/png', 16));
    await s.vehicles.addPhoto('veh-1-05', makeFile('f.jpg', 'image/jpeg', 16));
    const part = await s.parts.create({
      vehicleId: 'veh-1-05',
      name: 'Filtro',
      partNumber: null,
      purchasedFrom: 'Tienda',
      purchasedOn: null,
      quantity: 1,
      unitCostUsd: 10,
      notes: null,
    });
    await s.parts.update(part.id, { unitCostUsd: 12 });

    const forbidden = [
      () => s.parts.remove(part.id),
      () => s.vehicles.removeCirculationCard('veh-1-05'),
      () => s.vehicles.update('veh-1-05', { brand: 'Hino' }),
      () => s.vehicles.remove('veh-1-05'),
      () => s.fleets.create({ name: 'X', ownerName: 'Y', description: null }),
      () => s.users.list(),
      () => s.demo!.reset(),
    ];
    for (const call of forbidden) await expect(call()).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('Jefatura: vehicles and deletions yes; fleets, users and sample data no', async () => {
    const s = as('jefatura@demo.segovia');
    await s.vehicles.update('veh-1-05', { brand: 'Hino' });
    await s.vehicles.remove('veh-2-01');
    await expect(s.fleets.remove('fleet-2')).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.users.list()).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.demo!.reset()).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('Admin: everything, including users with the last-admin protection', async () => {
    const s = as('admin@demo.segovia');
    await s.fleets.create({ name: 'Flota 3', ownerName: 'Dueño', description: null });
    expect((await s.users.list()).map((u) => u.email)).toContain('operario@demo.segovia');
    await s.users.assignRole('user-demo-operario', 'manager');
    await expect(s.users.assignRole('user-demo-admin', 'operator')).rejects.toBeInstanceOf(
      LastAdminError,
    );
    await expect(s.users.setActive('user-demo-admin', false)).rejects.toBeInstanceOf(
      LastAdminError,
    );
    await s.demo!.reset();
  });

  it('nobody signed in: every call is refused', async () => {
    const s = as(null);
    await expect(s.fleets.list()).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.files.get('x')).rejects.toBeInstanceOf(ForbiddenError);
  });
});
