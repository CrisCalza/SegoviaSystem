import {
  INTERNAL_ROLES,
  USER_ROLES,
  type InternalRole,
  type ManagedUser,
  type UserRole,
} from '@/domain';
import { InvalidRoleError, LastAdminError, NotFoundError } from '../errors';
import type { DemoAccount } from '../types';

export const MOCK_USERS_KEY = 'segovia.mock.users.v1';

/** Password of every sample account (demo mode only; never a real credential). */
export const DEMO_PASSWORD = 'demo1234';

/** Sample accounts: the three internal roles, a reserved role (driver) and an inactive account. */
export const DEFAULT_DEMO_USERS: readonly ManagedUser[] = [
  {
    id: 'user-demo-admin',
    email: 'admin@demo.segovia',
    fullName: 'Ana Admin',
    role: 'fleet_admin',
    isActive: true,
  },
  {
    id: 'user-demo-jefatura',
    email: 'jefatura@demo.segovia',
    fullName: 'Julio Jefatura',
    role: 'manager',
    isActive: true,
  },
  {
    id: 'user-demo-operario',
    email: 'operario@demo.segovia',
    fullName: 'Olga Operaria',
    role: 'operator',
    isActive: true,
  },
  {
    id: 'user-demo-piloto',
    email: 'piloto@demo.segovia',
    fullName: 'Pedro Piloto',
    role: 'driver',
    isActive: true,
  },
  {
    id: 'user-demo-inactivo',
    email: 'inactivo@demo.segovia',
    fullName: 'Iris Inactiva',
    role: 'operator',
    isActive: false,
  },
];

function isManagedUser(value: unknown): value is ManagedUser {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.email === 'string' &&
    typeof v.fullName === 'string' &&
    typeof v.isActive === 'boolean' &&
    (USER_ROLES as readonly unknown[]).includes(v.role)
  );
}

/**
 * Sample users kept in localStorage, shared by the demo auth and the Usuarios screen, with the
 * same rules as the database functions (internal roles only, never without an active Admin).
 */
export class MockUserStore {
  constructor(private readonly storage: Storage | null) {}

  list(): ManagedUser[] {
    const raw = this.storage?.getItem(MOCK_USERS_KEY);
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.every(isManagedUser)) return parsed;
      } catch {
        // Fall back to the defaults below.
      }
    }
    return DEFAULT_DEMO_USERS.map((u) => ({ ...u }));
  }

  byId(id: string): ManagedUser | undefined {
    return this.list().find((u) => u.id === id);
  }

  byEmail(email: string): ManagedUser | undefined {
    const normalized = email.trim().toLowerCase();
    return this.list().find((u) => u.email === normalized);
  }

  demoAccounts(): DemoAccount[] {
    return this.list().map(({ email, role, isActive }) => ({ email, role, isActive }));
  }

  assignRole(id: string, role: InternalRole | UserRole): void {
    if (!(INTERNAL_ROLES as readonly string[]).includes(role)) throw new InvalidRoleError(role);
    this.change(id, (u) => ({ ...u, role }));
  }

  setActive(id: string, active: boolean): void {
    this.change(id, (u) => ({ ...u, isActive: active }));
  }

  reset(): void {
    this.storage?.removeItem(MOCK_USERS_KEY);
  }

  private change(id: string, update: (user: ManagedUser) => ManagedUser): void {
    const users = this.list();
    const index = users.findIndex((u) => u.id === id);
    const current = users[index];
    if (!current) throw new NotFoundError('user', id);
    const next = update(current);
    const isActiveAdmin = (u: ManagedUser) => u.role === 'fleet_admin' && u.isActive;
    if (isActiveAdmin(current) && !isActiveAdmin(next)) {
      const others = users.filter((u) => u.id !== id && isActiveAdmin(u));
      if (others.length === 0) throw new LastAdminError();
    }
    users[index] = next;
    this.storage?.setItem(MOCK_USERS_KEY, JSON.stringify(users));
  }
}
