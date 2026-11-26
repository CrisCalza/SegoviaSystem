// Calendar dates in El Salvador (America/El_Salvador, UTC-6, no daylight saving time).
// The database compares dates with sv_today(), so the security check must use the same day:
// new Date().toISOString() is UTC, which is already "tomorrow" from 18:00 in El Salvador.

const FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/El_Salvador',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** YYYY-MM-DD of `now` in El Salvador (same as sv_today() in the database). */
export function svToday(now = new Date()) {
  return FORMAT.format(now);
}

/** YYYY-MM-DD plus `days` calendar days (pure date arithmetic, no time zone involved). */
export function svAddDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
