/**
 * Login lockout (REQ-001 BR-8): 5 wrong passwords in a row for one account lock it for 5 minutes;
 * a successful login resets the count (R6-Q5, R7-Q6).
 *
 * When the lock is set, the count starts again from 0, so the next 5 wrong passwords after the lock
 * ends lock it again (team reading of "5 in a row").
 */

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 5;

export function isLocked(lockedUntil: Date | null, now: Date): boolean {
  return lockedUntil !== null && lockedUntil.getTime() > now.getTime();
}

export interface FailureOutcome {
  failedLoginCount: number;
  lockedUntil: Date | null;
}

/** State after one more wrong password, given the count after incrementing. */
export function afterFailure(countAfterIncrement: number, now: Date): FailureOutcome {
  if (countAfterIncrement >= MAX_FAILED_LOGINS) {
    return { failedLoginCount: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) };
  }
  return { failedLoginCount: countAfterIncrement, lockedUntil: null };
}
