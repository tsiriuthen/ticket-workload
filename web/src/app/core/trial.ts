/**
 * Days left in the trial (REQ-001 BR-16, AC-16). Times arrive from the API in UTC (SA decision S1);
 * days are counted as calendar days in the display time zone. In REQ-001 that is the browser's time zone
 * (design.md, team inference until there is a time-zone setting).
 *
 * Example: created 23:30 on 23 Nov in Bangkok, trial ends 23:30 on 21 Feb. On 3 Dec, at any hour, the
 * page shows 80 days left.
 */

export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/** The calendar date of an instant in a time zone, as days since 1970-01-01. */
function dayNumber(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Math.round(Date.UTC(get('year'), get('month') - 1, get('day')) / 86_400_000);
}

export function trialDaysLeft(trialEndsAt: Date | string, now: Date, timeZone: string): number {
  const end = typeof trialEndsAt === 'string' ? new Date(trialEndsAt) : trialEndsAt;
  if (end.getTime() <= now.getTime()) return 0;
  return dayNumber(end, timeZone) - dayNumber(now, timeZone);
}

export function formatDate(instant: Date | string, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone, dateStyle: 'long' }).format(typeof instant === 'string' ? new Date(instant) : instant);
}
