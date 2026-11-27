/**
 * Workload rules (REQ-007). Pure functions; the routes read Tickets and working hours and call these, so the warning,
 * the team dashboard, the member page and the project dashboard all agree (design.md, Rules in code).
 */
import type { TicketStatus } from './tasks.ts';

/** REQ-007 BR-1, R28-Q1: only these steps count towards a person's workload. */
export const COUNTED: readonly TicketStatus[] = ['IN_PROGRESS', 'SUBMITTED', 'RECHECK'];

export type Level = 'OK' | 'NEAR' | 'OVER';

/** REQ-007 BR-3: nearly overloaded above this share of one working day (strictly more, design S3). */
export const NEAR_SHARE = 0.8;

export interface Workload {
  minutes: number;
  /** days of work, rounded to one decimal for display (REQ-007 BR-2, section 6) */
  days: number;
  level: Level;
}

/** REQ-007 BR-1 to BR-3: full estimates of counted Tickets against one working day of `hoursPerDay`. */
export function workloadOf(estimateMinutes: readonly number[], hoursPerDay: number): Workload {
  const minutes = estimateMinutes.reduce((a, b) => a + b, 0);
  const day = hoursPerDay * 60;
  const days = Math.round((minutes / day) * 10) / 10;
  const level: Level = minutes > day ? 'OVER' : minutes > NEAR_SHARE * day ? 'NEAR' : 'OK';
  return { minutes, days, level };
}

export function counts(status: TicketStatus): boolean {
  return COUNTED.includes(status);
}

export interface TimedTicket {
  status: TicketStatus;
  estimateMinutes: number | null;
  startedAt: Date | null;
  doneAt: Date | null;
}

/** REQ-007 BR-4, R28-Q2: clock time since the latest start (or until done) longer than the estimate. */
export function overEstimate(t: TimedTicket, now: Date): boolean {
  if (!t.startedAt || !t.estimateMinutes) return false;
  const limit = t.estimateMinutes * 60_000;
  if (t.status === 'DONE') return !!t.doneAt && t.doneAt.getTime() - t.startedAt.getTime() > limit;
  if (!counts(t.status)) return false;
  return now.getTime() - t.startedAt.getTime() > limit;
}

/** Minutes from the latest start to done, for "estimate against actual" (REQ-007 BR-12). */
export function actualMinutes(t: TimedTicket): number | null {
  if (!t.startedAt || !t.doneAt) return null;
  return Math.round((t.doneAt.getTime() - t.startedAt.getTime()) / 60_000);
}
