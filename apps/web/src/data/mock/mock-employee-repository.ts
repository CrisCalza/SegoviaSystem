import { wouldCreateCycle, type Employee, type EmployeeRole } from '@/domain';
import type { EmployeeRow } from '../seed';
import {
  NotFoundError,
  RuleError,
  type CreateEmployeeInput,
  type EmployeeRepository,
  type UpdateEmployeeInput,
} from '../types';
import { clone, newId, nowIso, type MockDatabase, type MockTables } from './mock-database';

/** Joins the role code from employee_roles, as the database read does. */
function toEmployee(row: EmployeeRow, tables: Readonly<MockTables>): Employee {
  const role = tables.employeeRoles.find((r) => r.id === row.roleId);
  return clone({ ...row, roleCode: role?.code ?? 'driver' });
}

const byName = (a: EmployeeRow, b: EmployeeRow) => a.fullName.localeCompare(b.fullName, 'es');

/**
 * Same rules as public.employees: the role must exist, the hierarchy never forms a cycle
 * (employees_prevent_cycle), the account link is unique, and an employee still referenced by a
 * driver assignment cannot be deleted (RESTRICT). Capabilities are checked by withPermissions.
 */
export class MockEmployeeRepository implements EmployeeRepository {
  constructor(private readonly db: MockDatabase) {}

  async listRoles(): Promise<EmployeeRole[]> {
    return clone(this.db.read().employeeRoles);
  }

  async list(): Promise<Employee[]> {
    const tables = this.db.read();
    return [...tables.employees].sort(byName).map((e) => toEmployee(e, tables));
  }

  async getById(id: string): Promise<Employee | null> {
    const tables = this.db.read();
    const row = tables.employees.find((e) => e.id === id);
    return row ? toEmployee(row, tables) : null;
  }

  async create(input: CreateEmployeeInput): Promise<Employee> {
    const id = newId('emp');
    this.assertReferences(input);
    const now = nowIso();
    const row: EmployeeRow = {
      ...this.clean(input),
      id,
      profileId: null,
      createdAt: now,
      updatedAt: now,
    };
    this.db.write((t) => {
      t.employees.push(row);
    });
    return toEmployee(row, this.db.read());
  }

  async update(id: string, input: UpdateEmployeeInput): Promise<Employee> {
    const current = this.require(id);
    this.assertReferences(input);
    if (
      input.supervisorId !== undefined &&
      wouldCreateCycle(this.db.read().employees, id, input.supervisorId)
    ) {
      throw new RuleError('supervisor_cycle');
    }
    return this.save({ ...current, ...this.clean(input), id, updatedAt: nowIso() });
  }

  async remove(id: string): Promise<void> {
    this.require(id);
    if (this.db.read().vehicleDrivers.some((d) => d.employeeId === id)) {
      throw new RuleError('in_use', 'vehicle_drivers');
    }
    this.db.write((t) => {
      t.employees = t.employees
        .filter((e) => e.id !== id)
        // ON DELETE SET NULL: subordinates are left without a supervisor.
        .map((e) => (e.supervisorId === id ? { ...e, supervisorId: null } : e));
    });
  }

  async linkAccount(id: string, profileId: string | null): Promise<Employee> {
    const current = this.require(id);
    if (
      profileId !== null &&
      this.db.read().employees.some((e) => e.id !== id && e.profileId === profileId)
    ) {
      throw new RuleError('account_taken');
    }
    return this.save({ ...current, profileId, updatedAt: nowIso() });
  }

  private save(row: EmployeeRow): Employee {
    this.db.write((t) => {
      t.employees = t.employees.map((e) => (e.id === row.id ? row : e));
    });
    return toEmployee(row, this.db.read());
  }

  private require(id: string): EmployeeRow {
    const row = this.db.read().employees.find((e) => e.id === id);
    if (!row) throw new NotFoundError('Employee', id);
    return row;
  }

  private assertReferences(input: UpdateEmployeeInput): void {
    const { employeeRoles, employees } = this.db.read();
    if (input.roleId !== undefined && !employeeRoles.some((r) => r.id === input.roleId)) {
      throw new NotFoundError('EmployeeRole', input.roleId);
    }
    const supervisorId = input.supervisorId;
    if (
      supervisorId !== undefined &&
      supervisorId !== null &&
      !employees.some((e) => e.id === supervisorId)
    ) {
      throw new NotFoundError('Employee', supervisorId);
    }
  }

  private clean<T extends UpdateEmployeeInput>(input: T): T {
    return {
      ...input,
      ...(input.fullName !== undefined && { fullName: input.fullName.trim() }),
      ...(input.phone !== undefined && { phone: input.phone?.trim() || null }),
    };
  }
}
