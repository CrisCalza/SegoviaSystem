import { beforeAll, describe, expect, it } from 'vitest';
import type { Fleet, Maintenance, Vehicle, VehicleModel } from '@/domain';
import { todayIso } from '@/lib/calendar';
import {
  AccessDeniedError,
  DuplicateValueError,
  FleetHasVehiclesError,
  ForbiddenError,
  MaintenanceNotScheduledError,
  NotFoundError,
  RuleError,
  type CreateVehicleInput,
} from '../types';
import { describePhaseBContract } from './contract-phase-b';
import { describePhaseCContract } from './contract-phase-c';
import { describePhaseDContract } from './contract-phase-d';
import { describePhaseEContract } from './contract-phase-e';
import { describeCompatibleContract } from './contract-compatible';
import { pngFile, type ContractEnv } from './harness';

/**
 * The repository contract. Every case works only on objects it creates, named with the run
 * suffix ("Contrato <RUN> ..."), never on sample data, and tracks them in the ledger. Both
 * implementations must give the same results and throw the same error classes.
 */
export function describeRepositoryContract(setup: () => Promise<ContractEnv>) {
  let env: ContractEnv;
  let fleet: Fleet;
  let otherFleet: Fleet;
  let model: VehicleModel;
  let vehicleSeq = 0;

  const admin = () => env.services.admin;
  const manager = () => env.services.manager;
  const operator = () => env.services.operator;
  const label = (what: string) => `Contrato ${env.run} ${what}`;

  async function newVehicle(overrides: Partial<CreateVehicleInput> = {}): Promise<Vehicle> {
    vehicleSeq += 1;
    const code = `C${env.run}-${vehicleSeq}`;
    const vehicle = await admin().vehicles.create({
      fleetId: fleet.id,
      internalCode: code,
      plate: `P${env.run}${vehicleSeq}`,
      vin: null,
      modelId: model.id,
      year: 2023,
      color: null,
      type: 'truck',
      fuelType: 'diesel',
      mileageKm: 1000,
      status: 'available',
      notes: null,
      circulationCardExpiresOn: null,
      ...overrides,
    });
    env.track('vehicles', vehicle.id, code);
    return vehicle;
  }

  async function newFleet(what: string): Promise<Fleet> {
    const created = await admin().fleets.create({
      name: label(what),
      ownerName: 'Prueba de contrato',
      description: null,
    });
    env.track('fleets', created.id, created.name);
    return created;
  }

  beforeAll(async () => {
    env = await setup();
    fleet = await newFleet('flota');
    otherFleet = await newFleet('flota destino');
    model = await admin().catalogs.vehicleModels.create({
      brand: `Contrato ${env.run}`,
      model: 'Modelo',
    });
    env.track('vehicle_models', model.id, `${model.brand} ${model.model}`);
  });

  describe('accounts', () => {
    it('driver and inactive accounts cannot sign in to the web', async () => {
      for (const account of Object.values(env.deniedAccounts)) {
        await expect(env.newAuth().signIn(account)).rejects.toBeInstanceOf(AccessDeniedError);
      }
    });

    it('each role sees its own capabilities', async () => {
      const [a, m, o] = await Promise.all(
        [admin(), manager(), operator()].map((s) => s.auth.getCurrentUser()),
      );
      expect(a?.capabilities).toContain('fleets.manage');
      expect(m?.capabilities).not.toContain('fleets.manage');
      expect(m?.capabilities).toContain('vehicles.delete');
      expect(o?.capabilities).not.toContain('vehicles.delete');
      expect(o?.capabilities).toContain('files.upload');
    });
  });

  describe('fleets', () => {
    it('create, read with stats, update', async () => {
      const stats = await admin().fleets.listWithStats();
      expect(stats.find((f) => f.id === fleet.id)?.vehicleCount).toBe(0);
      const updated = await admin().fleets.update(fleet.id, { description: 'Descripción' });
      expect(updated.description).toBe('Descripción');
      expect((await admin().fleets.getById(fleet.id))?.name).toBe(label('flota'));
    });

    it('only the Admin manages fleets', async () => {
      await expect(
        manager().fleets.create({ name: label('no'), ownerName: 'x', description: null }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(
        operator().fleets.update(fleet.id, { description: 'no' }),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it('a fleet with vehicles cannot be deleted; an empty one can', async () => {
      const temp = await newFleet('vacía');
      await admin().fleets.remove(temp.id);
      env.deleted('fleets', temp.id);
      expect(await admin().fleets.getById(temp.id)).toBeNull();

      await newVehicle();
      const error = await admin()
        .fleets.remove(fleet.id)
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(FleetHasVehiclesError);
      expect((error as FleetHasVehiclesError).vehicleCount).toBeGreaterThan(0);
    });

    it('a missing fleet is null', async () => {
      expect(await admin().fleets.getById(crypto.randomUUID())).toBeNull();
    });
  });

  describe('vehicles', () => {
    it('create reads brand and model from the vehicle model, codes normalized', async () => {
      const vehicle = await newVehicle({ plate: `  p${env.run}  x ` });
      expect(vehicle.brand).toBe(`Contrato ${env.run}`);
      expect(vehicle.model).toBe('Modelo');
      expect(vehicle.plate).toBe(`P${env.run} X`);
      expect(await admin().vehicles.isPlateTaken(`p${env.run} x`)).toBe(true);
      expect(await admin().vehicles.isPlateTaken(`p${env.run} x`, vehicle.id)).toBe(false);
    });

    it('duplicate plate or internal code names the field', async () => {
      const first = await newVehicle();
      const plateError = await newVehicle({ plate: first.plate }).catch((e: unknown) => e);
      expect(plateError).toBeInstanceOf(DuplicateValueError);
      expect((plateError as DuplicateValueError).field).toBe('plate');
      const codeError = await admin()
        .vehicles.update(first.id, { internalCode: `C${env.run}-1` })
        .catch((e: unknown) => e);
      expect(codeError).toBeInstanceOf(DuplicateValueError);
      expect((codeError as DuplicateValueError).field).toBe('internalCode');
    });

    it('update, move to another fleet, and the lists follow', async () => {
      const vehicle = await newVehicle();
      const updated = await manager().vehicles.update(vehicle.id, { color: 'Rojo' });
      expect(updated.color).toBe('Rojo');
      await manager().vehicles.moveToFleet([vehicle.id], otherFleet.id);
      expect((await admin().vehicles.listByFleet(otherFleet.id)).map((v) => v.id)).toContain(
        vehicle.id,
      );
      expect((await admin().vehicles.listAll()).some((v) => v.id === vehicle.id)).toBe(true);
    });

    it('the Operario cannot edit or delete vehicles', async () => {
      const vehicle = await newVehicle();
      await expect(
        operator().vehicles.update(vehicle.id, { color: 'Verde' }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      await expect(operator().vehicles.remove(vehicle.id)).rejects.toBeInstanceOf(ForbiddenError);
      expect((await admin().vehicles.getById(vehicle.id))?.color).toBeNull();
    });

    it('deleting a vehicle that does not exist is NotFound; an existing one goes away', async () => {
      await expect(
        admin().vehicles.update(crypto.randomUUID(), { color: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundError);
      const vehicle = await newVehicle();
      await manager().vehicles.remove(vehicle.id);
      env.deleted('vehicles', vehicle.id);
      expect(await admin().vehicles.getById(vehicle.id)).toBeNull();
    });
  });

  describe('vehicle files', () => {
    it('a file type the bucket does not allow fails before uploading, with the validation error', async () => {
      const vehicle = await newVehicle();
      const binary = Object.assign(
        new Blob([new Uint8Array([1, 2, 3])], { type: 'application/octet-stream' }),
        {
          name: 'datos.bin',
        },
      );
      const error = await operator()
        .vehicles.setCirculationCard(vehicle.id, binary)
        .then(() => null)
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(RuleError);
      expect((error as RuleError).code).toBe('invalid_file_type');
      expect((await admin().vehicles.getById(vehicle.id))?.circulationCard).toBeNull();
    });

    it('a file without type or with an upper-case type uploads with the type of its extension', async () => {
      const vehicle = await newVehicle();
      const png = pngFile('foto-sin-tipo.png');
      const untyped = Object.assign(png.slice(0, png.size, ''), { name: 'foto-sin-tipo.png' });
      const withCard = await operator().vehicles.setCirculationCard(vehicle.id, untyped);
      expect(withCard.circulationCard?.mimeType).toBe('image/png');
      const upper = Object.assign(png.slice(0, png.size, 'IMAGE/PNG'), { name: 'TARJETA.PNG' });
      const replaced = await operator().vehicles.setCirculationCard(vehicle.id, upper);
      expect(replaced.circulationCard?.mimeType).toBe('image/png');
    });

    it('circulation card: upload, replace (old file gone), remove', async () => {
      const vehicle = await newVehicle();
      const progress: number[] = [];
      const withCard = await operator().vehicles.setCirculationCard(
        vehicle.id,
        pngFile('tarjeta.png'),
        { onProgress: (f) => progress.push(f) },
      );
      expect(progress[0]).toBe(0);
      expect(progress.at(-1)).toBe(1);
      const first = withCard.circulationCard;
      expect(first?.fileName).toBe('tarjeta.png');
      expect(await admin().files.getUrl(first?.id ?? '')).toEqual(expect.any(String));

      // The Operario can replace (files.upload): the old file is deleted from storage.
      const replaced = await operator().vehicles.setCirculationCard(
        vehicle.id,
        pngFile('tarjeta-2.png'),
      );
      expect(replaced.circulationCard?.id).not.toBe(first?.id);
      expect(await admin().files.getUrl(first?.id ?? '')).toBeNull();

      // Removing needs files.delete.
      await expect(operator().vehicles.removeCirculationCard(vehicle.id)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      const cleared = await manager().vehicles.removeCirculationCard(vehicle.id);
      expect(cleared.circulationCard).toBeNull();
      expect(await admin().files.getUrl(replaced.circulationCard?.id ?? '')).toBeNull();
    });

    it('plate image: upload and remove', async () => {
      const vehicle = await newVehicle();
      const withPlate = await admin().vehicles.setPlateImage(vehicle.id, pngFile('placa.png'));
      expect(withPlate.plateImage?.mimeType).toBe('image/png');
      const cleared = await admin().vehicles.removePlateImage(vehicle.id);
      expect(cleared.plateImage).toBeNull();
      expect(await admin().files.getUrl(withPlate.plateImage?.id ?? '')).toBeNull();
    });

    it('photos: first is primary, set primary, remove passes primary to the oldest', async () => {
      const vehicle = await newVehicle();
      const one = await operator().vehicles.addPhoto(vehicle.id, pngFile('uno.png'));
      expect(one.photos).toHaveLength(1);
      expect(one.photos[0]?.isPrimary).toBe(true);
      const two = await operator().vehicles.addPhoto(vehicle.id, pngFile('dos.png'));
      const second = two.photos.find((p) => p.file.fileName === 'dos.png');
      expect(second?.isPrimary).toBe(false);
      const primary = await operator().vehicles.setPrimaryPhoto(vehicle.id, second?.id ?? '');
      expect(primary.photos.find((p) => p.isPrimary)?.id).toBe(second?.id);

      await expect(
        operator().vehicles.removePhoto(vehicle.id, second?.id ?? ''),
      ).rejects.toBeInstanceOf(ForbiddenError);
      const after = await manager().vehicles.removePhoto(vehicle.id, second?.id ?? '');
      expect(after.photos).toHaveLength(1);
      expect(after.photos[0]?.isPrimary).toBe(true);
      expect(await admin().files.getUrl(second?.file.id ?? '')).toBeNull();
    });

    it('a missing file has no URL (the screen shows the fallback image)', async () => {
      const vehicle = await newVehicle();
      expect(await admin().files.getUrl(`${vehicle.id}/photos/no-existe.png`)).toBeNull();
    });
  });

  describe('maintenances', () => {
    let vehicle: Vehicle;
    let scheduled: Maintenance;

    beforeAll(async () => {
      vehicle = await newVehicle();
    });

    it('schedule and edit (Operario)', async () => {
      scheduled = await operator().maintenances.create({
        vehicleId: vehicle.id,
        title: label('aceite'),
        description: null,
        scheduledOn: todayIso(),
        recurrence: { unit: 'months', every: 3 },
        notes: null,
      });
      env.track('maintenances', scheduled.id, scheduled.title);
      expect(scheduled.status).toBe('scheduled');
      const edited = await operator().maintenances.update(scheduled.id, { notes: 'Nota' });
      expect(edited.notes).toBe('Nota');
    });

    it('complete creates the next occurrence and raises the odometer', async () => {
      const result = await operator().maintenances.complete(
        scheduled.id,
        { completedOn: todayIso(), mileageKm: 5000, costUsd: 12.5, completionNotes: 'Hecho' },
        { nextScheduledOn: '2099-01-15' },
      );
      expect(result.maintenance.status).toBe('completed');
      expect(result.maintenance.costUsd).toBe(12.5);
      expect(result.next?.scheduledOn).toBe('2099-01-15');
      expect(result.next?.seriesId).toBe(scheduled.seriesId);
      expect(result.odometer).toEqual({ previousKm: 1000, newKm: 5000 });
      if (result.next) env.track('maintenances', result.next.id, 'siguiente');
      expect((await admin().vehicles.getById(vehicle.id))?.mileageKm).toBe(5000);
    });

    it('a completed one cannot be edited, completed again or cancelled', async () => {
      await expect(
        operator().maintenances.update(scheduled.id, { notes: 'x' }),
      ).rejects.toBeInstanceOf(MaintenanceNotScheduledError);
      await expect(operator().maintenances.cancel(scheduled.id)).rejects.toBeInstanceOf(
        MaintenanceNotScheduledError,
      );
      await expect(
        operator().maintenances.complete(
          scheduled.id,
          { completedOn: todayIso(), mileageKm: null, costUsd: null, completionNotes: null },
          { nextScheduledOn: null },
        ),
      ).rejects.toBeInstanceOf(MaintenanceNotScheduledError);
    });

    it('a future completion date is refused', async () => {
      const other = await operator().maintenances.create({
        vehicleId: vehicle.id,
        title: label('frenos'),
        description: null,
        scheduledOn: todayIso(),
        recurrence: null,
        notes: null,
      });
      env.track('maintenances', other.id, other.title);
      const error = await operator()
        .maintenances.complete(
          other.id,
          { completedOn: '2099-12-31', mileageKm: null, costUsd: null, completionNotes: null },
          { nextScheduledOn: null },
        )
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(RuleError);
      expect((error as RuleError).code).toBe('completed_on_in_future');
    });

    it('cancel, and only Admin or Jefatura delete', async () => {
      const list = await admin().maintenances.listByVehicle(vehicle.id);
      const next = list.find((m) => m.status === 'scheduled' && m.scheduledOn === '2099-01-15');
      expect(next).toBeDefined();
      const cancelled = await operator().maintenances.cancel(next?.id ?? '');
      expect(cancelled.status).toBe('cancelled');
      await expect(operator().maintenances.remove(next?.id ?? '')).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      await manager().maintenances.remove(next?.id ?? '');
      env.deleted('maintenances', next?.id ?? '');
      expect(await admin().maintenances.getById(next?.id ?? '')).toBeNull();
      expect((await admin().maintenances.listScheduled()).some((m) => m.id === next?.id)).toBe(
        false,
      );
    });
  });

  describe('employees and driver assignments', () => {
    it('create, hierarchy without cycles, delete', async () => {
      const roles = await admin().employees.listRoles();
      const mechanicRole = roles.find((r) => r.code === 'mechanic');
      expect(mechanicRole).toBeDefined();
      const boss = await manager().employees.create({
        fullName: label('jefe'),
        phone: null,
        roleId: mechanicRole?.id ?? '',
        supervisorId: null,
        isActive: true,
      });
      env.track('employees', boss.id, boss.fullName);
      const worker = await manager().employees.create({
        fullName: label('mecánico'),
        phone: ' 7000-0000 ',
        roleId: mechanicRole?.id ?? '',
        supervisorId: boss.id,
        isActive: true,
      });
      env.track('employees', worker.id, worker.fullName);
      expect(worker.roleCode).toBe('mechanic');
      expect(worker.phone).toBe('7000-0000');

      const cycle = await manager()
        .employees.update(boss.id, { supervisorId: worker.id })
        .catch((e: unknown) => e);
      expect(cycle).toBeInstanceOf(RuleError);
      expect((cycle as RuleError).code).toBe('supervisor_cycle');

      await expect(operator().employees.update(worker.id, { phone: null })).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      await manager().employees.remove(worker.id);
      env.deleted('employees', worker.id);
      expect(await admin().employees.getById(worker.id)).toBeNull();
    });

    it('assign a driver today, refuse repeats, end the assignment', async () => {
      const roles = await admin().employees.listRoles();
      const driverRole = roles.find((r) => r.code === 'driver');
      const driver = await admin().employees.create({
        fullName: label('piloto'),
        phone: null,
        roleId: driverRole?.id ?? '',
        supervisorId: null,
        isActive: true,
      });
      env.track('employees', driver.id, driver.fullName);
      const vehicle = await newVehicle();
      const today = todayIso();

      await expect(
        operator().vehicleDrivers.assign(vehicle.id, driver.id, today),
      ).rejects.toBeInstanceOf(ForbiddenError);
      const assigned = await manager().vehicleDrivers.assign(vehicle.id, driver.id, today);
      expect(assigned.assignedTo).toBeNull();
      const again = await manager()
        .vehicleDrivers.assign(vehicle.id, driver.id, today)
        .catch((e: unknown) => e);
      expect(again).toBeInstanceOf(RuleError);
      expect(['already_assigned', 'invalid_date']).toContain((again as RuleError).code);

      expect(
        (await admin().vehicleDrivers.listCurrentByEmployee(driver.id)).map((d) => d.vehicleId),
      ).toEqual([vehicle.id]);
      const ended = await manager().vehicleDrivers.end(vehicle.id);
      expect(ended.assignedTo).toBe(today);
      const none = await manager()
        .vehicleDrivers.end(vehicle.id)
        .catch((e: unknown) => e);
      expect((none as RuleError).code).toBe('no_active_assignment');

      // Still referenced by the assignment history: cannot be deleted.
      const inUse = await admin()
        .employees.remove(driver.id)
        .catch((e: unknown) => e);
      expect((inUse as RuleError).code).toBe('in_use');
    });

    it('a mechanic cannot be assigned as driver', async () => {
      const roles = await admin().employees.listRoles();
      const mechanic = await admin().employees.create({
        fullName: label('no piloto'),
        phone: null,
        roleId: roles.find((r) => r.code === 'mechanic')?.id ?? '',
        supervisorId: null,
        isActive: true,
      });
      env.track('employees', mechanic.id, mechanic.fullName);
      const vehicle = await newVehicle();
      const error = await admin()
        .vehicleDrivers.assign(vehicle.id, mechanic.id, todayIso())
        .catch((e: unknown) => e);
      expect((error as RuleError).code).toBe('invalid_driver');
    });
  });

  describe('catalogs', () => {
    it('duplicates ignoring case, in use, and only catalogs.manage writes', async () => {
      const dup = await admin()
        .catalogs.vehicleModels.create({ brand: model.brand.toUpperCase(), model: 'MODELO' })
        .catch((e: unknown) => e);
      expect((dup as RuleError).code).toBe('duplicate');

      await newVehicle();
      const inUse = await admin()
        .catalogs.vehicleModels.remove(model.id)
        .catch((e: unknown) => e);
      expect((inUse as RuleError).code).toBe('in_use');
      const listed = (await admin().catalogs.vehicleModels.list()).find((m) => m.id === model.id);
      expect(listed?.vehicleCount).toBeGreaterThan(0);

      const category = await manager().catalogs.partCategories.create({
        name: label('categoría'),
      });
      env.track('part_categories', category.id, category.name);
      await expect(
        operator().catalogs.partCategories.update(category.id, { name: label('x') }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      const renamed = await manager().catalogs.partCategories.update(category.id, {
        name: label('categoría 2'),
      });
      expect(renamed.name).toBe(label('categoría 2'));
      await manager().catalogs.partCategories.remove(category.id);
      env.deleted('part_categories', category.id);

      const unit = await admin().catalogs.units.create({
        code: `c${env.run.toLowerCase()}`,
        name: label('unidad'),
      });
      env.track('units_of_measure', unit.id, unit.name);
      const type = await admin().catalogs.maintenanceTypes.create({
        name: label('tipo'),
        description: null,
        frequencyMonths: 6,
        isActive: true,
      });
      env.track('maintenance_types', type.id, type.name);
      const inactive = await admin().catalogs.maintenanceTypes.update(type.id, {
        isActive: false,
      });
      expect(inactive.isActive).toBe(false);
    });
  });

  describe('users', () => {
    it('only users.manage lists the users', async () => {
      const users = await admin().users.list();
      expect(users.length).toBeGreaterThan(0);
      await expect(manager().users.list()).rejects.toBeInstanceOf(ForbiddenError);
      await expect(operator().users.list()).rejects.toBeInstanceOf(ForbiddenError);
    });
  });

  describePhaseBContract(() => env);
  describePhaseCContract(() => env);
  describePhaseDContract(() => env);
  describePhaseEContract(() => env);
  describeCompatibleContract(() => env);
}
