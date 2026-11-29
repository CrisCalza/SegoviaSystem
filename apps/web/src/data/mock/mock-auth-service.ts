import { accessDeniedReason, capabilitiesFor, type AppUser, type ManagedUser } from '@/domain';
import { AccessDeniedError, InvalidCredentialsError } from '../errors';
import type { AuthService, DemoAccount, SignInInput } from '../types';
import { DEMO_PASSWORD, MockUserStore } from './mock-users';

export const MOCK_SESSION_KEY = 'segovia.mock.session.v2';

function defaultStorage(): Storage | null {
  return typeof localStorage === 'undefined' ? null : localStorage;
}

export function toAppUser(user: ManagedUser): AppUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    isActive: user.isActive,
    capabilities: capabilitiesFor(user.role, user.isActive),
  };
}

/**
 * Demo auth: only the sample accounts (password demo1234) sign in, with the role stored for
 * them (the Usuarios screen can change it). Any other email or password is refused. Accounts
 * that cannot use the web app (inactive, reserved role) are refused after the password check.
 */
export class MockAuthService implements AuthService {
  constructor(
    private readonly storage: Storage | null = defaultStorage(),
    private readonly users = new MockUserStore(storage),
  ) {}

  readonly demoPassword = DEMO_PASSWORD;

  get demoAccounts(): readonly DemoAccount[] {
    return this.users.demoAccounts();
  }

  async getCurrentUser(): Promise<AppUser | null> {
    const id = this.sessionUserId();
    if (!id) return null;
    const stored = this.users.byId(id);
    if (!stored) {
      this.storage?.removeItem(MOCK_SESSION_KEY);
      return null;
    }
    const user = toAppUser(stored);
    if (accessDeniedReason(user)) {
      // Deactivated or moved to a reserved role while signed in: the session ends.
      this.storage?.removeItem(MOCK_SESSION_KEY);
      return null;
    }
    return user;
  }

  async signIn({ email, password }: SignInInput): Promise<AppUser> {
    const stored = this.users.byEmail(email);
    if (!stored || password !== DEMO_PASSWORD) throw new InvalidCredentialsError();
    const user = toAppUser(stored);
    const reason = accessDeniedReason(user);
    if (reason) throw new AccessDeniedError(reason);
    this.storage?.setItem(MOCK_SESSION_KEY, JSON.stringify({ userId: user.id }));
    return user;
  }

  async signOut(): Promise<void> {
    this.storage?.removeItem(MOCK_SESSION_KEY);
  }

  /** Signing out in another tab removes the session key: this tab hears it as a session end. */
  onSessionEnd(listener: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    const onStorage = (event: StorageEvent) => {
      if (event.key === MOCK_SESSION_KEY && event.newValue === null) listener();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }

  /** The signed-in account id, read synchronously (the audit actor of the demo layer). */
  sessionUserId(): string | null {
    const raw = this.storage?.getItem(MOCK_SESSION_KEY);
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null && 'userId' in parsed) {
        const { userId } = parsed as { userId: unknown };
        return typeof userId === 'string' ? userId : null;
      }
    } catch {
      // A broken value is the same as no session.
    }
    return null;
  }
}
