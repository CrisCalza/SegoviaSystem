import type { Capability } from '@/domain';
import { ForbiddenError, NotFoundError } from '../errors';
import type { Database } from '@/types/database';
import type { DataClient } from './client';
import { translateError, type ErrorContext } from './error-translator';

/** Generated table names, or any newer table (see LooseClient). */
export type TableName = keyof Database['public']['Tables'] | (string & {});

/**
 * RLS does not raise an error when it refuses an UPDATE or DELETE: the statement just changes
 * 0 rows. Every write asks for the changed rows back; when none came back, this tells why: the
 * row is visible (so the policy refused it: ForbiddenError) or it does not exist (NotFoundError).
 */
export async function zeroRowsError(
  client: DataClient,
  table: TableName,
  id: string,
  entity: string,
  capability: Capability,
): Promise<Error> {
  const { data } = await client
    .from(table as 'fleets')
    .select('id')
    .eq('id', id)
    .maybeSingle();
  return data ? new ForbiddenError(capability) : new NotFoundError(entity, id);
}

/** The single changed row of a write, or the reason there is none. */
export async function changedRow<T>(
  client: DataClient,
  result: { data: T[] | null; error: unknown },
  where: { table: TableName; id: string; entity: string; capability: Capability },
): Promise<T> {
  if (result.error) {
    throw translateError(result.error, {
      entity: where.entity,
      id: where.id,
      capability: where.capability,
    });
  }
  const row = result.data?.[0];
  if (row === undefined) {
    throw await zeroRowsError(client, where.table, where.id, where.entity, where.capability);
  }
  return row;
}

/** Rows of a read, or the translated error. */
export function rowsOf<T>(
  result: { data: T[] | null; error: unknown },
  ctx: ErrorContext = {},
): T[] {
  if (result.error) throw translateError(result.error, ctx);
  return result.data ?? [];
}

/** The row of a maybeSingle() read (null when missing), or the translated error. */
export function maybeRow<T>(
  result: { data: T | null; error: unknown },
  ctx: ErrorContext = {},
): T | null {
  if (result.error) throw translateError(result.error, ctx);
  return result.data;
}
