import { z } from 'zod';
import { accessDeniedReason, CAPABILITIES, USER_ROLES, type AppUser } from '@/domain';
import {
  AccessDeniedError,
  AuthNetworkError,
  EmailNotConfirmedError,
  InvalidCredentialsError,
} from '../errors';
import type { AuthService, SignInInput } from '../types';
import type { SupabaseAuthError, SupabaseLike, SupabaseSession } from './client';

const profileSchema = z.object({
  id: z.string(),
  full_name: z.string(),
  role: z.enum(USER_ROLES),
  is_active: z.boolean(),
});

const capabilitiesSchema = z.array(z.enum(CAPABILITIES));

/** Maps a Supabase Auth error to the app's errors (messages are shown in Spanish by the UI). */
export function mapSignInError(error: SupabaseAuthError): Error {
  const code = error.code ?? '';
  const message = error.message.toLowerCase();
  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) {
    return new InvalidCredentialsError();
  }
  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return new EmailNotConfirmedError();
  }
  if (
    error.name === 'AuthRetryableFetchError' ||
    error.status === 0 ||
    message.includes('failed to fetch') ||
    message.includes('network')
  ) {
    return new AuthNetworkError();
  }
  return new Error(error.message);
}

/**
 * Real login with Supabase Auth (email and password). The user is the auth session plus the
 * own profile (every user can read theirs) and my_capabilities(). Only accounts that can use
 * the web app keep their session (ACC-02); others are signed out right away.
 */
export class SupabaseAuthService implements AuthService {
  private cached: Promise<AppUser | null> | null = null;
  private signingOut = false;
  private readonly listeners = new Set<() => void>();
  private subscribed = false;

  constructor(private readonly getClient: () => Promise<SupabaseLike>) {}

  async getCurrentUser(): Promise<AppUser | null> {
    this.cached ??= this.loadCurrentUser().catch((error: unknown) => {
      this.cached = null;
      throw error;
    });
    return this.cached;
  }

  async signIn({ email, password }: SignInInput): Promise<AppUser> {
    const client = await this.client();
    let result: Awaited<ReturnType<SupabaseLike['auth']['signInWithPassword']>>;
    try {
      result = await client.auth.signInWithPassword({ email: email.trim(), password });
    } catch {
      throw new AuthNetworkError();
    }
    if (result.error) throw mapSignInError(result.error);
    const session = result.data.session;
    if (!session) throw new InvalidCredentialsError();

    const user = await this.userFor(client, session);
    const reason = accessDeniedReason(user);
    if (reason) {
      await this.quietSignOut(client);
      throw new AccessDeniedError(reason);
    }
    this.cached = Promise.resolve(user);
    return user;
  }

  async signOut(): Promise<void> {
    const client = await this.client();
    await this.quietSignOut(client);
  }

  /**
   * A data call found the session expired or revoked (401 / JWT expired): close it locally and
   * tell the screens, which go to the login with "Tu sesión expiró".
   */
  async expireSession(): Promise<void> {
    const client = await this.client();
    await this.quietSignOut(client);
    for (const listener of this.listeners) listener();
  }

  onSessionEnd(listener: () => void): () => void {
    this.listeners.add(listener);
    void this.client();
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async client(): Promise<SupabaseLike> {
    const client = await this.getClient();
    if (!this.subscribed) {
      this.subscribed = true;
      client.auth.onAuthStateChange((event) => {
        // Any change (sign in, refresh, user update) invalidates the cached user.
        this.cached = null;
        // SIGNED_OUT that we did not ask for: the session expired or was closed elsewhere.
        if (event === 'SIGNED_OUT' && !this.signingOut) {
          for (const listener of this.listeners) listener();
        }
      });
    }
    return client;
  }

  private async loadCurrentUser(): Promise<AppUser | null> {
    const client = await this.client();
    const { data, error } = await client.auth.getSession();
    if (error || !data.session) return null;
    const user = await this.userFor(client, data.session);
    if (accessDeniedReason(user)) {
      await this.quietSignOut(client);
      return null;
    }
    return user;
  }

  private async userFor(client: SupabaseLike, session: SupabaseSession): Promise<AppUser> {
    const [profileResult, capabilitiesResult] = await Promise.all([
      client
        .from('profiles')
        .select('id, full_name, role, is_active')
        .eq('id', session.user.id)
        .maybeSingle(),
      client.rpc('my_capabilities'),
    ]);
    if (profileResult.error) throw new Error(profileResult.error.message);
    if (capabilitiesResult.error) throw new Error(capabilitiesResult.error.message);
    // No profile row (should not happen: the auth trigger creates one): no access.
    const profile = profileResult.data === null ? null : profileSchema.parse(profileResult.data);
    const capabilities = capabilitiesSchema.parse(capabilitiesResult.data ?? []);
    return {
      id: session.user.id,
      email: session.user.email ?? '',
      fullName: profile?.full_name ?? session.user.email ?? '',
      role: profile?.role ?? 'observer',
      isActive: profile?.is_active ?? false,
      capabilities: profile?.is_active ? capabilities : [],
    };
  }

  private async quietSignOut(client: SupabaseLike): Promise<void> {
    this.signingOut = true;
    try {
      await client.auth.signOut();
    } finally {
      this.signingOut = false;
      this.cached = Promise.resolve(null);
    }
  }
}
