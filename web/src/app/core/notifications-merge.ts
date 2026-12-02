/**
 * A live update refetches the newest page of notifications. Merge it into the list on screen by id instead of
 * replacing the list, so items already shown stay, older pages loaded with "Show more" are kept, and no skeleton
 * is needed (REQ-014 BR-13, AC-11, design T5).
 */
export function mergeNewest<T extends { id: string }>(current: readonly T[], newest: readonly T[]): T[] {
  const fresh = new Set(newest.map((n) => n.id));
  return [...newest, ...current.filter((n) => !fresh.has(n.id))];
}
