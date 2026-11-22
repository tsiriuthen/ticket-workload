export const BASE_DELAY_MS = 1_000;
export const MAX_DELAY_MS = 5 * 60_000;

/**
 * Exponential backoff with jitter for failed outbox deliveries.
 * attempts = number of failed deliveries so far (1 after the first failure).
 * Jitter keeps many failed events from retrying in lockstep.
 */
export function nextAttemptDelayMs(attempts: number, random: () => number = Math.random): number {
  const exponential = Math.min(BASE_DELAY_MS * 2 ** Math.max(0, attempts - 1), MAX_DELAY_MS);
  return Math.round(exponential * (0.5 + random() * 0.5));
}
