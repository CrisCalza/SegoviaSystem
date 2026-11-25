import type { Employee } from './models';

type HierarchyRow = Pick<Employee, 'id' | 'supervisorId'>;

/**
 * Ids of everyone who reports to `employeeId`, directly or not. Always ends, even on a
 * malformed (cyclic) list.
 */
export function subordinateIds(
  employees: readonly HierarchyRow[],
  employeeId: string,
): Set<string> {
  const children = new Map<string, string[]>();
  for (const e of employees) {
    if (e.supervisorId === null) continue;
    const list = children.get(e.supervisorId) ?? [];
    list.push(e.id);
    children.set(e.supervisorId, list);
  }
  const found = new Set<string>();
  const pending = [...(children.get(employeeId) ?? [])];
  while (pending.length > 0) {
    const id = pending.pop();
    if (id === undefined || found.has(id) || id === employeeId) continue;
    found.add(id);
    pending.push(...(children.get(id) ?? []));
  }
  return found;
}

/**
 * True when making `supervisorId` the supervisor of `employeeId` would form a cycle: the
 * employee itself, or anyone who already reports to it. Same rule as the database trigger
 * employees_prevent_cycle.
 */
export function wouldCreateCycle(
  employees: readonly HierarchyRow[],
  employeeId: string,
  supervisorId: string | null,
): boolean {
  if (supervisorId === null) return false;
  if (supervisorId === employeeId) return true;
  return subordinateIds(employees, employeeId).has(supervisorId);
}

/** Who may be chosen as supervisor of `employeeId` (null = a new employee: anyone). */
export function supervisorCandidates<T extends HierarchyRow>(
  employees: readonly T[],
  employeeId: string | null,
): T[] {
  if (employeeId === null) return [...employees];
  const blocked = subordinateIds(employees, employeeId);
  return employees.filter((e) => e.id !== employeeId && !blocked.has(e.id));
}
