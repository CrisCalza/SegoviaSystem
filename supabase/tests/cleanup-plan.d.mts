export const HISTORY_TABLES: string[];
export const CLEANUP_ORDER: string[];
export const NAME_COLUMNS: Record<string, string>;
export function inCleanupOrder(tables: string[]): string[];
export function deleteInOrder(
  rowsByTable: Map<string, string[]>,
  remove: (table: string, ids: string[]) => Promise<string[]>,
): Promise<Map<string, string[]>>;
export function cleanupSqlBlock(options: {
  title: string;
  rowsByTable: Map<string, string[]>;
  baseline?: Record<string, number> | null;
  nameGuard?: Record<string, { column: string; like: string }>;
}): string;
export function findLeftovers(
  client: unknown,
  options: { prefix: string; existing: string[]; vehicleCode?: RegExp },
): Promise<Map<string, string[]>>;
