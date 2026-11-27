import { z } from 'zod';
import { USER_ROLES, type InternalRole, type ManagedUser } from '@/domain';
import type { UserRepository } from '../types';
import type { SupabaseLike, SupabaseResult } from './client';
import { translateError } from './error-translator';

const userRowSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  full_name: z.string(),
  role: z.enum(USER_ROLES),
  is_active: z.boolean(),
});

/** Errors of list_users, assign_role and set_user_active, through the shared translator. */
export function mapUserError(error: NonNullable<SupabaseResult['error']>, userId = ''): Error {
  return translateError(error, { id: userId, capability: 'users.manage' });
}

/** Usuarios screen with Supabase: list_users(), assign_role() and set_user_active(). */
export class SupabaseUserRepository implements UserRepository {
  constructor(private readonly getClient: () => Promise<SupabaseLike>) {}

  async list(): Promise<ManagedUser[]> {
    const client = await this.getClient();
    const { data, error } = await client.rpc('list_users');
    if (error) throw mapUserError(error);
    return z
      .array(userRowSchema)
      .parse(data ?? [])
      .map((row) => ({
        id: row.id,
        email: row.email ?? '',
        fullName: row.full_name,
        role: row.role,
        isActive: row.is_active,
      }));
  }

  async assignRole(userId: string, role: InternalRole): Promise<void> {
    const client = await this.getClient();
    const { error } = await client.rpc('assign_role', { p_user_id: userId, p_role: role });
    if (error) throw mapUserError(error, userId);
  }

  async setActive(userId: string, active: boolean): Promise<void> {
    const client = await this.getClient();
    const { error } = await client.rpc('set_user_active', { p_user_id: userId, p_active: active });
    if (error) throw mapUserError(error, userId);
  }
}
