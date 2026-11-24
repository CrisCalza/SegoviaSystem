import { capabilitiesFor, type AppUser } from '@/domain';
import type { AuthService, SignInInput } from '../types';

export const MOCK_SESSION_KEY = 'segovia.mock.session.v1';

function defaultStorage(): Storage | null {
  return typeof localStorage === 'undefined' ? null : localStorage;
}

/**
 * Mock auth: any email with a non-empty password signs in as a fleet admin.
 * No credentials are stored anywhere; this is for local development only.
 */
export class MockAuthService implements AuthService {
  constructor(private readonly storage: Storage | null = defaultStorage()) {}

  async getCurrentUser(): Promise<AppUser | null> {
    const raw = this.storage?.getItem(MOCK_SESSION_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AppUser;
    } catch {
      return null;
    }
  }

  async signIn({ email, password }: SignInInput): Promise<AppUser> {
    if (!email.trim() || !password) throw new Error('Correo y contraseña son obligatorios');
    const user: AppUser = {
      id: 'user-mock-admin',
      email: email.trim().toLowerCase(),
      fullName: 'Administrador de ejemplo',
      role: 'fleet_admin',
      isActive: true,
      capabilities: capabilitiesFor('fleet_admin', true),
    };
    this.storage?.setItem(MOCK_SESSION_KEY, JSON.stringify(user));
    return user;
  }

  async signOut(): Promise<void> {
    this.storage?.removeItem(MOCK_SESSION_KEY);
  }
}
