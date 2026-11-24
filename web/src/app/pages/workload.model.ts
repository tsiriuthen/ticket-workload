/** Shapes returned by the workload API (REQ-007). */

export type Level = 'OK' | 'NEAR' | 'OVER';

export interface PersonWorkload {
  userId: string;
  hoursPerDay: number;
  minutes: number;
  days: number;
  level: Level;
}

export interface TeamRow extends PersonWorkload {
  name: string;
  team: { id: string; name: string | null } | null;
}

export interface MemberTicket {
  ticketId: string;
  /** null when the viewer may not open the Task (design S1) */
  task: { id: string; title: string } | null;
  project: { id: string; code: string };
  status: string;
  estimateMinutes: number | null;
  startedAt: string | null;
  doneAt: string | null;
  actualMinutes: number | null;
  overEstimate: boolean;
}

export interface MemberWorkload {
  member: { userId: string; active: boolean; team: { id: string; name: string | null } | null; hoursPerDay: number | null };
  workload: { minutes: number; days: number; level: Level } | null;
  open: MemberTicket[];
  done: MemberTicket[];
}

export interface ProjectWorkload {
  people: (PersonWorkload & { name: string; projectMinutes: number; projectTickets: number })[];
  taskCounts: Record<string, number>;
}

export const LEVEL_SEVERITY: Record<Level, 'success' | 'warn' | 'danger'> = { OK: 'success', NEAR: 'warn', OVER: 'danger' };

/** Minutes as "h:mm" hours, e.g. 90 → "1.5". */
export function hours(minutes: number | null): string {
  if (minutes === null) return '—';
  return String(Math.round((minutes / 60) * 10) / 10);
}
