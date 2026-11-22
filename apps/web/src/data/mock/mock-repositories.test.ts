import { beforeEach, describe, expect, it } from 'vitest';
import { NotFoundError } from '../types';
import { createMockServices, MockDatabase, MOCK_STORAGE_KEY } from './index';
import { MockAuthService } from './mock-auth-service';

function freshServices() {
  return createMockServices(new MockDatabase());
}

describe('mock data layer', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('seed', () => {
    it('starts with 2 fleets and 3 vehicles per fleet', async () => {
      const { fleets, vehicles } = freshServices();
      const list = await fleets.list();
      expect(list).toHaveLength(2);
      for (const fleet of list) {
        expect(await vehicles.listByFleet(fleet.id)).toHaveLength(3);
      }
    });
  });

  describe('fleets CRUD', () => {
    it('creates, reads, updates and deletes a fleet', async () => {
      const { fleets } = freshServices();

      const created = await fleets.create({ name: 'Flota Prueba', description: null });
      expect(created.id).toMatch(/^fleet-/);
      expect(await fleets.getById(created.id)).toEqual(created);

      const updated = await fleets.update(created.id, { description: 'Editada' });
      expect(updated.description).toBe('Editada');
      expect(updated.name).toBe('Flota Prueba');
      expect((await fleets.getById(created.id))?.description).toBe('Editada');

      await fleets.remove(created.id);
      expect(await fleets.getById(created.id)).toBeNull();
    });

    it('throws NotFoundError for unknown ids', async () => {
      const { fleets } = freshServices();
      await expect(fleets.update('nope', { name: 'x' })).rejects.toBeInstanceOf(NotFoundError);
      await expect(fleets.remove('nope')).rejects.toBeInstanceOf(NotFoundError);
    });

    it('cascades deletion to vehicles, parts and maintenances', async () => {
      const { fleets, vehicles, parts, maintenances } = freshServices();
      const [fleet] = await fleets.list();
      const fleetVehicles = await vehicles.listByFleet(fleet!.id);
      await fleets.remove(fleet!.id);
      for (const v of fleetVehicles) {
        expect(await vehicles.getById(v.id)).toBeNull();
        expect(await parts.listByVehicle(v.id)).toEqual([]);
        expect(await maintenances.listByVehicle(v.id)).toEqual([]);
      }
    });

    it('returns copies that cannot mutate stored data', async () => {
      const { fleets } = freshServices();
      const [first] = await fleets.list();
      first!.name = 'Mutada';
      expect((await fleets.getById(first!.id))?.name).not.toBe('Mutada');
    });
  });

  describe('vehicles CRUD', () => {
    it('creates, reads, updates and deletes a vehicle', async () => {
      const { fleets, vehicles } = freshServices();
      const [fleet] = await fleets.list();

      const created = await vehicles.create({
        fleetId: fleet!.id,
        plate: 'C-999999',
        type: 'van',
        brand: 'Marca X',
        model: 'Modelo X',
        year: 2025,
        status: 'available',
        mileageKm: 0,
        circulationCardExpiresOn: null,
      });
      expect(await vehicles.listByFleet(fleet!.id)).toContainEqual(created);

      const updated = await vehicles.update(created.id, { status: 'in_shop' });
      expect(updated.status).toBe('in_shop');

      await vehicles.remove(created.id);
      expect(await vehicles.getById(created.id)).toBeNull();
    });

    it('rejects vehicles for a fleet that does not exist', async () => {
      const { vehicles } = freshServices();
      await expect(
        vehicles.create({
          fleetId: 'missing',
          plate: 'X',
          type: 'truck',
          brand: 'B',
          model: 'M',
          year: 2020,
          status: 'available',
          mileageKm: 0,
          circulationCardExpiresOn: null,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('parts and attachments CRUD', () => {
    it('creates, updates and deletes a part with attachments', async () => {
      const { parts } = freshServices();
      const part = await parts.create({
        vehicleId: 'veh-n1',
        name: 'Filtro de aire',
        partNumber: null,
        installedOn: '2026-11-01',
        nextReplacementOn: '2027-05-01',
        notes: null,
      });
      expect(await parts.getById(part.id)).toEqual(part);

      const renamed = await parts.update(part.id, { name: 'Filtro de aire (nuevo)' });
      expect(renamed.name).toBe('Filtro de aire (nuevo)');

      const att = await parts.addAttachment({
        partId: part.id,
        fileName: 'factura.pdf',
        storagePath: 'mock/factura.pdf',
        mimeType: 'application/pdf',
        kind: 'invoice',
      });
      expect(await parts.listAttachments(part.id)).toEqual([att]);

      await parts.remove(part.id);
      expect(await parts.getById(part.id)).toBeNull();
      expect(await parts.listAttachments(part.id)).toEqual([]);
    });
  });

  describe('maintenances CRUD', () => {
    it('creates, updates and deletes a maintenance', async () => {
      const { maintenances } = freshServices();
      const item = await maintenances.create({
        vehicleId: 'veh-c2',
        title: 'Alineación',
        description: null,
        status: 'scheduled',
        scheduledOn: '2026-12-10',
        completedOn: null,
        mileageKm: null,
        costUsd: null,
      });
      expect(await maintenances.listByVehicle('veh-c2')).toContainEqual(item);

      const done = await maintenances.update(item.id, {
        status: 'completed',
        completedOn: '2026-12-10',
        costUsd: 40,
      });
      expect(done.status).toBe('completed');

      await maintenances.remove(item.id);
      expect(await maintenances.getById(item.id)).toBeNull();
    });
  });

  describe('localStorage persistence', () => {
    it('writes the seed to localStorage on first use', () => {
      new MockDatabase();
      expect(localStorage.getItem(MOCK_STORAGE_KEY)).not.toBeNull();
    });

    it('keeps changes across new instances (page reload)', async () => {
      const first = freshServices();
      const created = await first.fleets.create({ name: 'Persistente', description: null });
      const [vehicle] = await first.vehicles.listByFleet('fleet-norte');
      await first.vehicles.update(vehicle!.id, { mileageKm: 123 });
      await first.fleets.remove('fleet-costa');

      const afterReload = freshServices();
      expect(await afterReload.fleets.getById(created.id)).toEqual(created);
      expect((await afterReload.vehicles.getById(vehicle!.id))?.mileageKm).toBe(123);
      expect(await afterReload.fleets.getById('fleet-costa')).toBeNull();
    });

    it('re-seeds when stored data is corrupted', async () => {
      localStorage.setItem(MOCK_STORAGE_KEY, '{not json');
      const { fleets } = freshServices();
      expect(await fleets.list()).toHaveLength(2);
    });

    it('reset() restores the seed', async () => {
      const db = new MockDatabase();
      const services = createMockServices(db);
      await services.fleets.remove('fleet-norte');
      db.reset();
      expect(await services.fleets.list()).toHaveLength(2);
    });
  });

  describe('auth', () => {
    it('signs in, persists the session and signs out', async () => {
      const auth = new MockAuthService();
      expect(await auth.getCurrentUser()).toBeNull();
      const user = await auth.signIn({ email: ' Admin@Ejemplo.test ', password: 'x' });
      expect(user.role).toBe('fleet_admin');
      expect(user.email).toBe('admin@ejemplo.test');
      expect(await new MockAuthService().getCurrentUser()).toEqual(user);
      await auth.signOut();
      expect(await auth.getCurrentUser()).toBeNull();
    });

    it('rejects empty credentials', async () => {
      await expect(new MockAuthService().signIn({ email: '', password: '' })).rejects.toThrow();
    });
  });
});
