const LOCALE = 'es-SV';

const numberFormatter = new Intl.NumberFormat(LOCALE);

const usdFormatter = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'USD' });

/** dd/mm/aaaa for a YYYY-MM-DD calendar date (no time zone shift: it is already a local date). */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

export function formatKm(km: number): string {
  return `${numberFormatter.format(km)} km`;
}

export function formatUsd(amount: number): string {
  return usdFormatter.format(amount);
}

const sizeFormatter = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${sizeFormatter.format(bytes / 1024)} KB`;
  return `${sizeFormatter.format(bytes / (1024 * 1024))} MB`;
}
