/** Canonical form for unique codes (plate, internal code): trimmed, single-spaced, uppercase. */
export function normalizeCode(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toUpperCase();
}

/** Lowercase and strip accents, for accent-insensitive search ("Camión" matches "camion"). */
export function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}
