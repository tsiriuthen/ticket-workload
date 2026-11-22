/**
 * Trial and package timing (REQ-001 BR-16 to BR-18).
 *
 * - An account gets one trial, on the first organisation it creates: 90 days from creation, with the
 *   chosen package taking effect on day 91, i.e. when the trial ends (R5-Q5, R7-Q4, R7-Q5, R8-Q2).
 * - Organisations created after the trial is used have no trial; the package takes effect at once (R8-Q1).
 * - During the trial the admin may change the package; the trial length does not change (R6-Q11).
 *
 * Times are instants in UTC (SA decision S1). Days left are counted on the front end in its display
 * time zone (web/ trialDaysLeft).
 */

export const TRIAL_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface SubscriptionTiming {
  trialEndsAt: Date | null;
  packageEffectiveAt: Date;
}

export function timingFor(trialAvailable: boolean, now: Date): SubscriptionTiming {
  if (!trialAvailable) {
    return { trialEndsAt: null, packageEffectiveAt: now };
  }
  const trialEndsAt = new Date(now.getTime() + TRIAL_DAYS * DAY_MS);
  return { trialEndsAt, packageEffectiveAt: trialEndsAt };
}

export function isInTrial(trialEndsAt: Date | null, now: Date): boolean {
  return trialEndsAt !== null && now.getTime() < trialEndsAt.getTime();
}

/**
 * Changing the package during the trial keeps the trial and moves nothing: the new package still takes
 * effect when the trial ends (AC-17). Changing it outside a trial belongs to REQ-011, so it is refused here.
 */
export function canChangePackage(trialEndsAt: Date | null, now: Date): boolean {
  return isInTrial(trialEndsAt, now);
}
