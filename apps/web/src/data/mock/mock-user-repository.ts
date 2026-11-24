import type { InternalRole, ManagedUser } from '@/domain';
import type { UserRepository } from '../types';
import type { MockUserStore } from './mock-users';

/** Usuarios screen in demo mode: the sample accounts, with the database rules. */
export class MockUserRepository implements UserRepository {
  constructor(private readonly store: MockUserStore) {}

  async list(): Promise<ManagedUser[]> {
    return this.store
      .list()
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'es') || a.email.localeCompare(b.email));
  }

  async assignRole(userId: string, role: InternalRole): Promise<void> {
    this.store.assignRole(userId, role);
  }

  async setActive(userId: string, active: boolean): Promise<void> {
    this.store.setActive(userId, active);
  }
}
