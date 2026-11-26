/** YYYY-MM-DD of `now` in El Salvador (same as sv_today() in the database). */
export function svToday(now?: Date): string;
/** YYYY-MM-DD plus `days` calendar days. */
export function svAddDays(iso: string, days: number): string;
