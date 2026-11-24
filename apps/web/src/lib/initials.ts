/** Up to two initials for an avatar: first letter of the first and last words ("Ana María López" → "AL"). */
export function initialsOf(name: string): string {
  const words = name
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  const initials = (first + last).toLocaleUpperCase('es');
  return initials || '?';
}
