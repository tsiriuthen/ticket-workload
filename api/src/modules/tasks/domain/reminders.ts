import type { TicketStatus } from './tasks.ts';

// REQ-008: reminders by the Requester (BR-7, BR-8) and due-date reminders (BR-6a). Pure, so the times are unit-tested.

/** The same Ticket is reminded at most once in this time (BR-7). */
export const REMIND_GAP_MS = 24 * 3_600_000;

/** Who a reminder goes to, or null when the step cannot be reminded (BR-7, BR-8). */
export function remindTarget(status: TicketStatus): 'ASSIGNEE' | 'HEAD' | null {
  if (status === 'WAITING_ESTIMATE') return 'ASSIGNEE';
  if (status === 'WAITING_HEAD') return 'HEAD';
  return null;
}

/** When the Ticket may be reminded again; null when it may be now. */
export function nextRemindAt(lastRemindedAt: Date | null, now: Date): Date | null {
  if (!lastRemindedAt) return null;
  const next = new Date(lastRemindedAt.getTime() + REMIND_GAP_MS);
  return next > now ? next : null;
}

/** Asia/Bangkok has no daylight saving: a fixed UTC+7 (REQ-008 BR-6a). */
const BANGKOK_OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;
export const DUE_TODAY_HOUR = 8;
export const DUE_SOON_MS = 30 * 60_000;

/** Midnight Asia/Bangkok of the day `at` falls on, as an instant. */
export function bangkokDayStart(at: Date): Date {
  const local = at.getTime() + BANGKOK_OFFSET_MS;
  return new Date(local - (((local % DAY_MS) + DAY_MS) % DAY_MS) - BANGKOK_OFFSET_MS);
}

/**
 * The due-date reminders that are due now (design T5): DUE_TODAY from 08:00 Bangkok on the due day, DUE_SOON in the
 * 30 minutes before the due time. The job runs every minute and records each one, so a late run still sends it once.
 */
export function dueKinds(dueAt: Date, now: Date): ('DUE_TODAY' | 'DUE_SOON')[] {
  const out: ('DUE_TODAY' | 'DUE_SOON')[] = [];
  const day = bangkokDayStart(dueAt);
  if (bangkokDayStart(now).getTime() === day.getTime() && now.getTime() >= day.getTime() + DUE_TODAY_HOUR * 3_600_000) out.push('DUE_TODAY');
  if (now.getTime() >= dueAt.getTime() - DUE_SOON_MS && now < dueAt) out.push('DUE_SOON');
  return out;
}

/** The due times the job looks at now: from midnight Bangkok today to the end of today or 30 minutes ahead. */
export function dueWindow(now: Date): { from: Date; to: Date } {
  const from = bangkokDayStart(now);
  const endOfDay = new Date(from.getTime() + DAY_MS);
  const soon = new Date(now.getTime() + DUE_SOON_MS);
  return { from, to: soon > endOfDay ? soon : endOfDay };
}
