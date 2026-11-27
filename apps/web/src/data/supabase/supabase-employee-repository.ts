import type { Employee, EmployeeRole } from '@/domain';
import type { CreateEmployeeInput, EmployeeRepository, UpdateEmployeeInput } from '../types';
import type { DataClient } from './client';
import { byText, EMPLOYEE_SELECT, employeeColumns, toEmployee, toEmployeeRole } from './mappers';
import { changedRow, maybeRow, rowsOf } from './rows';

const byName = (a: Employee, b: Employee) => byText(a.fullName, b.fullName);

/**
 * public.employees with the role code (employee_roles). The hierarchy rule is the trigger
 * employees_prevent_cycle (supervisor_cycle); deleting one still used by an assignment is a
 * RESTRICT foreign key (23503 → in_use); the account link needs users.manage (trigger
 * employees_guard_profile, 42501) and is unique (account_taken).
 */
export class SupabaseEmployeeRepository implements EmployeeRepository {
  constructor(private readonly getClient: () => Promise<DataClient>) {}

  async listRoles(): Promise<EmployeeRole[]> {
    const client = await this.getClient();
    return rowsOf(await client.from('employee_roles').select('id, code, name').order('name')).map(
      toEmployeeRole,
    );
  }

  async list(): Promise<Employee[]> {
    const client = await this.getClient();
    return rowsOf(await client.from('employees').select(EMPLOYEE_SELECT))
      .map(toEmployee)
      .sort(byName);
  }

  async getById(id: string): Promise<Employee | null> {
    const client = await this.getClient();
    const row = maybeRow(
      await client.from('employees').select(EMPLOYEE_SELECT).eq('id', id).maybeSingle(),
    );
    return row ? toEmployee(row) : null;
  }

  async create(input: CreateEmployeeInput): Promise<Employee> {
    const client = await this.getClient();
    const result = await client
      .from('employees')
      .insert({
        ...employeeColumns(input),
        full_name: input.fullName.trim(),
        role_id: input.roleId,
      })
      .select(EMPLOYEE_SELECT);
    return toEmployee(rowsOf(result, { entity: 'Employee', capability: 'employees.manage' })[0]);
  }

  async update(id: string, input: UpdateEmployeeInput): Promise<Employee> {
    const client = await this.getClient();
    const result = await client
      .from('employees')
      .update(employeeColumns(input))
      .eq('id', id)
      .select(EMPLOYEE_SELECT);
    return toEmployee(await changedRow(client, result, this.where(id, 'employees.manage')));
  }

  async remove(id: string): Promise<void> {
    const client = await this.getClient();
    const result = await client.from('employees').delete().eq('id', id).select('id');
    await changedRow(client, result, this.where(id, 'employees.manage'));
  }

  async linkAccount(id: string, profileId: string | null): Promise<Employee> {
    const client = await this.getClient();
    const result = await client
      .from('employees')
      .update({ profile_id: profileId })
      .eq('id', id)
      .select(EMPLOYEE_SELECT);
    return toEmployee(await changedRow(client, result, this.where(id, 'users.manage')));
  }

  private where(id: string, capability: 'employees.manage' | 'users.manage') {
    return { table: 'employees' as const, id, entity: 'Employee', capability };
  }
}
