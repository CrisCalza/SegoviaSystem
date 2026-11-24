import { describe, expect, it, vi } from 'vitest';
import {
  AccessDeniedError,
  AuthNetworkError,
  EmailNotConfirmedError,
  ForbiddenError,
  InvalidCredentialsError,
  LastAdminError,
} from '../errors';
import type { SupabaseAuthError, SupabaseLike, SupabaseResult, SupabaseSession } from './client';
import { SupabaseAuthService } from './supabase-auth-service';
import { SupabaseUserRepository } from './supabase-user-repository';

interface FakeState {
  session: SupabaseSession | null;
  signInError?: SupabaseAuthError;
  profile: Record<string, unknown> | null;
  capabilities: string[];
  rpc?: Record<string, SupabaseResult>;
}

function fakeClient(state: FakeState) {
  let onChange: ((event: string, session: SupabaseSession | null) => void) | undefined;
  const signOut = vi.fn(async () => {
    state.session = null;
    onChange?.('SIGNED_OUT', null);
    return { error: null };
  });
  const rpc = vi.fn(async (fn: string): Promise<SupabaseResult> => {
    if (state.rpc?.[fn]) return state.rpc[fn];
    if (fn === 'my_capabilities') return { data: state.capabilities, error: null };
    return { data: null, error: null };
  });
  const client: SupabaseLike = {
    auth: {
      getSession: async () => ({ data: { session: state.session }, error: null }),
      signInWithPassword: async () => {
        if (state.signInError) return { data: { session: null }, error: state.signInError };
        state.session = { user: { id: 'u1', email: 'ana@simov.test' } };
        return { data: { session: state.session }, error: null };
      },
      signOut,
      onAuthStateChange: (callback) => {
        onChange = callback;
        return { data: { subscription: { unsubscribe: () => undefined } } };
      },
    },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: state.profile, error: null }) }),
      }),
    }),
    rpc,
  };
  return {
    client,
    signOut,
    rpc,
    expireSession: () => onChange?.('SIGNED_OUT', null),
  };
}

const operatorProfile = { id: 'u1', full_name: 'Olga', role: 'operator', is_active: true };
const operatorCaps = ['data.read', 'files.upload', 'maintenances.create', 'maintenances.edit'];

describe('SupabaseAuthService', () => {
  it('signs in and builds the user from the own profile and my_capabilities()', async () => {
    const fake = fakeClient({
      session: null,
      profile: operatorProfile,
      capabilities: operatorCaps,
    });
    const auth = new SupabaseAuthService(async () => fake.client);
    const user = await auth.signIn({ email: ' ana@simov.test ', password: 'secreta' });
    expect(user).toEqual({
      id: 'u1',
      email: 'ana@simov.test',
      fullName: 'Olga',
      role: 'operator',
      isActive: true,
      capabilities: operatorCaps,
    });
    expect(await auth.getCurrentUser()).toEqual(user);
  });

  it('maps Supabase errors to Spanish-ready app errors', async () => {
    const cases: Array<[SupabaseAuthError, unknown]> = [
      [
        { message: 'Invalid login credentials', code: 'invalid_credentials' },
        InvalidCredentialsError,
      ],
      [{ message: 'Email not confirmed', code: 'email_not_confirmed' }, EmailNotConfirmedError],
      [
        { message: 'Failed to fetch', name: 'AuthRetryableFetchError', status: 0 },
        AuthNetworkError,
      ],
    ];
    for (const [signInError, type] of cases) {
      const fake = fakeClient({ session: null, signInError, profile: null, capabilities: [] });
      const auth = new SupabaseAuthService(async () => fake.client);
      await expect(auth.signIn({ email: 'a@b.c', password: 'x' })).rejects.toBeInstanceOf(
        type as new () => Error,
      );
    }
  });

  it('denies inactive accounts and reserved roles, and signs them out (ACC-02)', async () => {
    for (const [profile, reason] of [
      [{ ...operatorProfile, is_active: false }, 'inactive'],
      [{ ...operatorProfile, role: 'driver' }, 'role'],
    ] as const) {
      const fake = fakeClient({ session: null, profile, capabilities: [] });
      const auth = new SupabaseAuthService(async () => fake.client);
      await expect(auth.signIn({ email: 'a@b.c', password: 'x' })).rejects.toEqual(
        new AccessDeniedError(reason),
      );
      expect(fake.signOut).toHaveBeenCalled();
      expect(await auth.getCurrentUser()).toBeNull();
    }
  });

  it('an existing session of an account without access is closed on load', async () => {
    const fake = fakeClient({
      session: { user: { id: 'u1', email: 'p@x.y' } },
      profile: { ...operatorProfile, role: 'observer' },
      capabilities: [],
    });
    const auth = new SupabaseAuthService(async () => fake.client);
    expect(await auth.getCurrentUser()).toBeNull();
    expect(fake.signOut).toHaveBeenCalled();
  });

  it('reports a session that ends on its own, but not its own sign-out', async () => {
    const fake = fakeClient({
      session: null,
      profile: operatorProfile,
      capabilities: operatorCaps,
    });
    const auth = new SupabaseAuthService(async () => fake.client);
    const ended = vi.fn();
    auth.onSessionEnd(ended);
    await auth.signIn({ email: 'a@b.c', password: 'x' });
    await auth.signOut();
    expect(ended).not.toHaveBeenCalled();
    fake.expireSession();
    expect(ended).toHaveBeenCalledOnce();
  });
});

describe('SupabaseUserRepository', () => {
  it('lists users and maps the protections of the database functions', async () => {
    const fake = fakeClient({
      session: null,
      profile: null,
      capabilities: [],
      rpc: {
        list_users: {
          data: [
            { id: 'u1', email: 'a@b.c', full_name: 'Ana', role: 'fleet_admin', is_active: true },
          ],
          error: null,
        },
        assign_role: { data: null, error: { message: 'last_active_admin', code: 'P0001' } },
        set_user_active: { data: null, error: { message: 'not_authorized', code: '42501' } },
      },
    });
    const users = new SupabaseUserRepository(async () => fake.client);
    expect(await users.list()).toEqual([
      { id: 'u1', email: 'a@b.c', fullName: 'Ana', role: 'fleet_admin', isActive: true },
    ]);
    await expect(users.assignRole('u1', 'operator')).rejects.toBeInstanceOf(LastAdminError);
    await expect(users.setActive('u1', false)).rejects.toBeInstanceOf(ForbiddenError);
    expect(fake.rpc).toHaveBeenCalledWith('assign_role', { p_user_id: 'u1', p_role: 'operator' });
  });
});
