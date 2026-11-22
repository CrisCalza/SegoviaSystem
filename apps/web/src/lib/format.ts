const LOCALE = 'es-SV';

const dateFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const numberFormatter = new Intl.NumberFormat(LOCALE);

const usdFormatter = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'USD' });

/** Formats a YYYY-MM-DD date without timezone drift. */
export function formatDate(isoDate: string): string {
  return dateFormatter.format(new Date(`${isoDate.slice(0, 10)}T00:00:00Z`));
}

export function formatKm(km: number): string {
  return `${numberFormatter.format(km)} km`;
}

export function formatUsd(amount: number): string {
  return usdFormatter.format(amount);
}
