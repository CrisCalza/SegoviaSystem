import { beforeEach, describe, expect, it } from 'vitest';
import {
  AccessDeniedError,
  DuplicateValueError,
  FleetHasVehiclesError,
  InvalidCredentialsError,
  NotFoundError,
} from '../types';
import { MOCK_SESSION_KEY, MockAuthService } from './mock-auth-service';
import { MockDatabase, MOCK_STORAGE_KEY } from './mock-database';
import { DEMO_PASSWORD, MockUserStore } from './mock-users';
import { makeFile, testFileStorage, testServices, vehicleInput } from './test-utils';

describe('mock data layer', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('seed', () => {
    it('has "Flota 1" with 19 vehicles and "Flota 2" with 6, with different owners', async () => {
      const { fleets } = testServices().services;
      const list = await fleets.listWithStats();
      expect(list.map((f) => [f.name, f.vehicleCount])).toEqual([
        ['Flota 1', 19],
        ['Flota 2', 6],
      ]);
      expect(list[0]?.ownerName).not.toBe(list[1]?.ownerName);
    });

    it('has unique plates and internal codes, years 2014–2023 and all three statuses', async () => {
      const all = await testServices().services.vehicles.listAll();
      expect(new Set(all.map((v) => v.plate)).size).toBe(all.length);
      expect(new Set(all.map((v) => v.internalCode)).size).toBe(all.length);
      expect(all.every((v) => v.year >= 2014 && v.year <= 2023)).toBe(true);
      expect(new Set(all.map((v) => v.status))).toEqual(
        new Set(['available', 'in_shop', 'out_of_service']),
      );
    });
  });

  describe('fleets', () => {
    it('creates, reads, updates and deletes an empty fleet', async () => {
      const { fleets } = testServices().services;
      const created = await fleets.create({
        name: 'Flota 3',
        ownerName: 'Dueño',
        description: null,
      });
      expect(await fleets.getById(created.id)).toEqual(created);

      const updated = await fleets.update(created.id, { ownerName: 'Otro dueño' });
      expect(updated.ownerName).toBe('Otro dueño');
      expect(updated.name).toBe('Flota 3');

      await fleets.remove(created.id);
      expect(await fleets.getById(created.id)).toBeNull();
    });

    it('refuses to delete a fleet that still has vehicles', async () => {
      const { fleets } = testServices().services;
      const error = await fleets.remove('fleet-2').catch((e: unknown) => e);
      expect(error).toBeInstanceOf(FleetHasVehiclesError);
      expect((error as FleetHasVehiclesError).vehicleCount).toBe(6);
      expect(await fleets.getById('fleet-2')).not.toBeNull();
    });

    it('throws NotFoundError for unknown ids', async () => {
      const { fleets } = testServices().services;
      await expect(fleets.update('nope', { name: 'x' })).rejects.toBeInstanceOf(NotFoundError);
      await expect(fleets.remove('nope')).rejects.toBeInstanceOf(NotFoundError);
    });

    it('returns copies that cannot mutate stored data', async () => {
      const { fleets } = testServices().services;
      const [first] = await fleets.list();
      first!.name = 'Mutada';
      expect((await fleets.getById(first!.id))?.name).not.toBe('Mutada');
    });
  });

  describe('vehicles', () => {
    it('creates, reads, updates and deletes a vehicle', async () => {
      const { vehicles, fleets } = testServices().services;
      const created = await vehicles.create(
        vehicleInput({ plate: ' c-777 ', internalCode: 'x-1' }),
      );
      expect(created.plate).toBe('C-777');
      expect(created.internalCode).toBe('X-1');
      expect(await vehicles.listByFleet('fleet-1')).toContainEqual(created);
      expect((await fleets.listWithStats())[0]?.vehicleCount).toBe(20);

      const updated = await vehicles.update(created.id, { status: 'in_shop', notes: 'Frenos' });
      expect(updated).toMatchObject({ status: 'in_shop', notes: 'Frenos', plate: 'C-777' });

      await vehicles.remove(created.id);
      expect(await vehicles.getById(created.id)).toBeNull();
    });

    it('moves a vehicle to another fleet', async () => {
      const { vehicles, fleets } = testServices().services;
      await vehicles.update('veh-1-01', { fleetId: 'fleet-2' });
      const stats = await fleets.listWithStats();
      expect(stats.map((f) => f.vehicleCount)).toEqual([18, 7]);
      await expect(vehicles.update('veh-1-01', { fleetId: 'missing' })).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    it('enforces unique plate and internal code (case and spacing insensitive)', async () => {
      const { vehicles } = testServices().services;
      const existing = (await vehicles.getById('veh-1-01'))!;

      const dupPlate = await vehicles
        .create(vehicleInput({ plate: existing.plate.toLowerCase() }))
        .catch((e: unknown) => e);
      expect(dupPlate).toBeInstanceOf(DuplicateValueError);
      expect((dupPlate as DuplicateValueError).field).toBe('plate');

      const dupCode = await vehicles
        .update('veh-1-02', { internalCode: ` ${existing.internalCode.toLowerCase()} ` })
        .catch((e: unknown) => e);
      expect((dupCode as DuplicateValueError).field).toBe('internalCode');

      // Keeping its own values is fine.
      await expect(
        vehicles.update(existing.id, {
          plate: existing.plate,
          internalCode: existing.internalCode,
        }),
      ).resolves.toMatchObject({ id: existing.id });

      expect(await vehicles.isPlateTaken(existing.plate)).toBe(true);
      expect(await vehicles.isPlateTaken(existing.plate, existing.id)).toBe(false);
      expect(await vehicles.isInternalCodeTaken('NO-EXISTE')).toBe(false);
    });

    it('deleting a vehicle cascades to parts, maintenances and its circulation card', async () => {
      const { services, files } = testServices();
      const { vehicles, parts, maintenances } = services;
      const withCard = await vehicles.setCirculationCard(
        'veh-1-01',
        makeFile('tarjeta.png', 'image/png', 100),
      );
      const fileId = withCard.circulationCard!.id;

      await vehicles.remove('veh-1-01');
      expect(await parts.listByVehicle('veh-1-01')).toEqual([]);
      expect(await maintenances.listByVehicle('veh-1-01')).toEqual([]);
      expect(await files.get(fileId)).toBeNull();
    });
  });

  describe('circulation card', () => {
    it('uploads, replaces (deleting the old file) and removes the card', async () => {
      const { services, files } = testServices();
      const { vehicles } = services;

      const first = await vehicles.setCirculationCard(
        'veh-1-02',
        makeFile('frente.jpg', 'image/jpeg', 2048),
      );
      const firstRef = first.circulationCard!;
      expect(firstRef).toMatchObject({
        fileName: 'frente.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 2048,
      });
      expect((await files.get(firstRef.id))?.size).toBe(2048);

      const second = await vehicles.setCirculationCard(
        'veh-1-02',
        makeFile('tarjeta.pdf', 'application/pdf', 512),
      );
      expect(second.circulationCard?.fileName).toBe('tarjeta.pdf');
      expect(await files.get(firstRef.id)).toBeNull();

      const cleared = await vehicles.removeCirculationCard('veh-1-02');
      expect(cleared.circulationCard).toBeNull();
      expect(await files.get(second.circulationCard!.id)).toBeNull();
    });

    it('reports progress from 0 to 1', async () => {
      const { vehicles } = testServices().services;
      const progress: number[] = [];
      await vehicles.setCirculationCard('veh-1-03', makeFile('t.png', 'image/png', 4000), {
        onProgress: (p) => progress.push(p),
      });
      expect(progress[0]).toBe(0);
      expect(progress.at(-1)).toBe(1);
      expect(progress).toEqual([...progress].sort((a, b) => a - b));
      expect(progress.length).toBeGreaterThan(3);
    });
  });

  describe('persistence and reset', () => {
    it('writes the seed to localStorage on first use and drops the legacy key', () => {
      localStorage.setItem('segovia.mock.v1', '{}');
      new MockDatabase();
      expect(localStorage.getItem(MOCK_STORAGE_KEY)).not.toBeNull();
      expect(localStorage.getItem('segovia.mock.v1')).toBeNull();
    });

    it('keeps changes and files across new instances (page reload)', async () => {
      const dbName = `reload-${crypto.randomUUID()}`;
      const first = testServices(testFileStorage(dbName)).services;
      const created = await first.fleets.create({
        name: 'Persistente',
        ownerName: 'D',
        description: null,
      });
      await first.vehicles.update('veh-1-04', { mileageKm: 123 });
      const card = (
        await first.vehicles.setCirculationCard('veh-1-04', makeFile('t.webp', 'image/webp', 64))
      ).circulationCard!;

      const afterReload = testServices(testFileStorage(dbName));
      expect(await afterReload.services.fleets.getById(created.id)).toEqual(created);
      const vehicle = await afterReload.services.vehicles.getById('veh-1-04');
      expect(vehicle?.mileageKm).toBe(123);
      expect(vehicle?.circulationCard).toEqual(card);
      expect((await afterReload.files.get(card.id))?.type).toBe('image/webp');
    });

    it('re-seeds when stored data is corrupted', async () => {
      localStorage.setItem(MOCK_STORAGE_KEY, '{not json');
      expect(await testServices().services.fleets.list()).toHaveLength(2);
    });

    it('demo.reset() restores data and files to the seed but keeps the session', async () => {
      const { services, files, storage } = testServices();
      await services.fleets.create({ name: 'Extra', ownerName: 'D', description: null });
      await services.vehicles.remove('veh-2-01');
      const card = (
        await services.vehicles.setCirculationCard('veh-1-05', makeFile('t.png', 'image/png', 32))
      ).circulationCard!;

      await services.demo!.reset();

      const stats = await services.fleets.listWithStats();
      expect(stats.map((f) => [f.name, f.vehicleCount])).toEqual([
        ['Flota 1', 19],
        ['Flota 2', 6],
      ]);
      expect((await services.vehicles.getById('veh-1-05'))?.circulationCard).toBeNull();
      expect(await files.get(card.id)).toBeNull();
      expect(storage.getItem(MOCK_SESSION_KEY)).not.toBeNull();
      expect(await services.auth.getCurrentUser()).not.toBeNull();
    });
  });

  describe('auth', () => {
    it('signs in a sample account, persists the session and signs out', async () => {
      const auth = new MockAuthService();
      expect(await auth.getCurrentUser()).toBeNull();
      const user = await auth.signIn({ email: ' Operario@Demo.Segovia ', password: DEMO_PASSWORD });
      expect(user).toMatchObject({
        email: 'operario@demo.segovia',
        role: 'operator',
        isActive: true,
        capabilities: expect.arrayContaining(['data.read', 'parts.edit']),
      });
      expect(user.capabilities).not.toContain('vehicles.delete');
      expect(await new MockAuthService().getCurrentUser()).toEqual(user);
      await auth.signOut();
      expect(await auth.getCurrentUser()).toBeNull();
    });

    it('refuses any other email or password: no wildcard login', async () => {
      const auth = new MockAuthService();
      for (const [email, password] of [
        ['admin@demo.segovia', 'otra'],
        ['nadie@demo.segovia', DEMO_PASSWORD],
        ['admin@ejemplo.test', 'x'],
        ['', ''],
      ]) {
        await expect(auth.signIn({ email: email!, password: password! })).rejects.toBeInstanceOf(
          InvalidCredentialsError,
        );
      }
      expect(localStorage.getItem(MOCK_SESSION_KEY)).toBeNull();
    });

    it('denies the reserved role and the inactive account after the password check', async () => {
      const auth = new MockAuthService();
      await expect(
        auth.signIn({ email: 'piloto@demo.segovia', password: DEMO_PASSWORD }),
      ).rejects.toEqual(new AccessDeniedError('role'));
      await expect(
        auth.signIn({ email: 'inactivo@demo.segovia', password: DEMO_PASSWORD }),
      ).rejects.toEqual(new AccessDeniedError('inactive'));
      expect(await auth.getCurrentUser()).toBeNull();
    });

    it('ends the session when the account is deactivated while signed in', async () => {
      const store = new MockUserStore(localStorage);
      const auth = new MockAuthService(localStorage, store);
      await auth.signIn({ email: 'jefatura@demo.segovia', password: DEMO_PASSWORD });
      store.setActive('user-demo-jefatura', false);
      expect(await auth.getCurrentUser()).toBeNull();
      expect(localStorage.getItem(MOCK_SESSION_KEY)).toBeNull();
    });

    it('a sign-out in another tab is heard as the end of the session', async () => {
      const auth = new MockAuthService();
      let ended = 0;
      const stop = auth.onSessionEnd(() => ended++);
      window.dispatchEvent(new StorageEvent('storage', { key: MOCK_SESSION_KEY, newValue: null }));
      window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: null }));
      stop();
      window.dispatchEvent(new StorageEvent('storage', { key: MOCK_SESSION_KEY, newValue: null }));
      expect(ended).toBe(1);
    });
  });
});
