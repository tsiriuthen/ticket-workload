/** Up to two initials for an avatar: first letters of the first two words (one letter for a single word). */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((w) => Array.from(w)[0]!.toUpperCase()).join('');
}
