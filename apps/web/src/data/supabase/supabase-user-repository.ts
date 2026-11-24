import { z } from 'zod';
import { USER_ROLES, type InternalRole, type ManagedUser } from '@/domain';
import { ForbiddenError, InvalidRoleError, LastAdminError, NotFoundError } from '../errors';
import type { UserRepository } from '../types';
import type { SupabaseLike, SupabaseResult } from './client';

const userRowSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  full_name: z.string(),
  role: z.enum(USER_ROLES),
  is_active: z.boolean(),
});

/** Maps the errors raised by the user functions (see the roles migration). */
export function mapUserError(error: NonNullable<SupabaseResult['error']>, userId = ''): Error {
  const text = `${error.message} ${error.details ?? ''}`;
  if (text.includes('last_active_admin')) return new LastAdminError();
  if (text.includes('invalid_role')) return new InvalidRoleError(error.details ?? '');
  if (text.includes('user_not_found')) return new NotFoundError('user', userId);
  if (error.code === '42501' || text.includes('not_authorized')) {
    return new ForbiddenError('users.manage');
  }
  return new Error(error.message);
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
