import { assignDriverError, type IsoDate, type VehicleDriverAssignment } from '@/domain';
import { addDays, todayIso } from '@/lib/calendar';
import { NotFoundError, RuleError, type VehicleDriverRepository } from '../types';
import { clone, newId, nowIso, type MockDatabase } from './mock-database';

const newestFirst = (a: VehicleDriverAssignment, b: VehicleDriverAssignment) =>
  b.assignedFrom.localeCompare(a.assignedFrom);

/**
 * Same rules and error codes as assign_vehicle_driver / end_vehicle_driver (process 6): one
 * driver at a time per vehicle, the previous assignment closes the day before, no future starts.
 * `now` is injectable so tests can pin "today" (El Salvador).
 */
export class MockVehicleDriverRepository implements VehicleDriverRepository {
  constructor(
    private readonly db: MockDatabase,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async listByVehicle(vehicleId: string): Promise<VehicleDriverAssignment[]> {
    return clone(
      this.db
        .read()
        .vehicleDrivers.filter((d) => d.vehicleId === vehicleId)
        .sort(newestFirst),
    );
  }

  async listCurrentByEmployee(employeeId: string): Promise<VehicleDriverAssignment[]> {
    return clone(
      this.db
        .read()
        .vehicleDrivers.filter((d) => d.employeeId === employeeId && d.assignedTo === null)
        .sort(newestFirst),
    );
  }

  async assign(
    vehicleId: string,
    employeeId: string,
    assignedFrom: IsoDate,
  ): Promise<VehicleDriverAssignment> {
    const tables = this.db.read();
    const vehicle = tables.vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) throw new NotFoundError('Vehicle', vehicleId);
    const employee = tables.employees.find((e) => e.id === employeeId);
    const role = tables.employeeRoles.find((r) => r.id === employee?.roleId);
    const history = tables.vehicleDrivers.filter((d) => d.vehicleId === vehicleId);

    const error = assignDriverError({
      history,
      vehicleStatus: vehicle.status,
      isActiveDriver: employee?.isActive === true && role?.code === 'driver',
      employeeId,
      assignedFrom,
      today: todayIso(this.now()),
    });
    if (error) throw new RuleError(error);

    const now = nowIso();
    const current = history.find((d) => d.assignedTo === null);
    const created: VehicleDriverAssignment = {
      id: newId('vdrv'),
      vehicleId,
      employeeId,
      assignedFrom,
      assignedTo: null,
      createdAt: now,
      updatedAt: now,
    };
    this.db.write((t) => {
      if (current) {
        t.vehicleDrivers = t.vehicleDrivers.map((d) =>
          d.id === current.id ? { ...d, assignedTo: addDays(assignedFrom, -1), updatedAt: now } : d,
        );
      }
      t.vehicleDrivers.push(created);
    });
    return clone(created);
  }

  async end(vehicleId: string): Promise<VehicleDriverAssignment> {
    const tables = this.db.read();
    if (!tables.vehicles.some((v) => v.id === vehicleId)) {
      throw new NotFoundError('Vehicle', vehicleId);
    }
    const current = tables.vehicleDrivers.find(
      (d) => d.vehicleId === vehicleId && d.assignedTo === null,
    );
    if (!current) throw new RuleError('no_active_assignment');
    const ended: VehicleDriverAssignment = {
      ...current,
      assignedTo: todayIso(this.now()),
      updatedAt: nowIso(),
    };
    this.db.write((t) => {
      t.vehicleDrivers = t.vehicleDrivers.map((d) => (d.id === current.id ? ended : d));
    });
    return clone(ended);
  }
}
