/**
 * Task and Ticket rules (REQ-005). Pure functions; the routes load the data, run the compare-and-set update and
 * write history, participants and events (design.md, Rules in code).
 */

export type TicketStatus =
  | 'WAITING_ESTIMATE'
  | 'REJECTED'
  | 'WAITING_REQUESTER'
  | 'HOLD'
  | 'WAITING_HEAD'
  | 'SENT_BACK'
  | 'IN_PROGRESS'
  | 'CANCELLED';

export type TaskPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export const PRIORITIES: readonly TaskPriority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
export const DEFAULT_PRIORITY: TaskPriority = 'NORMAL'; // BR-4

/** BR-22. DONE is not reachable until REQ-006 adds a done Ticket status. */
export type TaskStatus = 'CANCELLED' | 'DONE' | 'IN_PROGRESS' | 'WAITING_APPROVAL' | 'PENDING';

export type TicketAction =
  | 'ESTIMATE'
  | 'REJECT'
  | 'APPROVE_TIME'
  | 'DECLINE_TIME'
  | 'HEAD_APPROVE'
  | 'HEAD_DECLINE'
  | 'RESEND'
  | 'REASSIGN'
  | 'CANCEL';

/** Who may press an action: the assignee, the Requester, or the assignee's head now. */
export type Actor = 'ASSIGNEE' | 'REQUESTER' | 'HEAD';

// Proposed lengths (design T5).
export const MAX_TITLE_LENGTH = 200;
export const MAX_DETAILS_LENGTH = 10_000;
export const MAX_REASON_LENGTH = 1_000;
export const MAX_ASSIGNEES = 50;

/** The whole Ticket state machine (design.md table, BR-9 to BR-19). */
const MACHINE: Record<TicketAction, { from: readonly TicketStatus[]; by: Actor }> = {
  ESTIMATE: { from: ['WAITING_ESTIMATE', 'HOLD'], by: 'ASSIGNEE' }, // BR-9, BR-11; no reject from Hold (S4)
  REJECT: { from: ['WAITING_ESTIMATE'], by: 'ASSIGNEE' }, // BR-10
  APPROVE_TIME: { from: ['WAITING_REQUESTER'], by: 'REQUESTER' }, // BR-11
  DECLINE_TIME: { from: ['WAITING_REQUESTER'], by: 'REQUESTER' }, // BR-11
  HEAD_APPROVE: { from: ['WAITING_HEAD'], by: 'HEAD' }, // BR-12, BR-16
  HEAD_DECLINE: { from: ['WAITING_HEAD'], by: 'HEAD' }, // BR-17
  RESEND: { from: ['REJECTED', 'SENT_BACK'], by: 'REQUESTER' }, // BR-18
  REASSIGN: { from: ['REJECTED', 'SENT_BACK'], by: 'REQUESTER' }, // BR-18
  CANCEL: {
    from: ['WAITING_ESTIMATE', 'REJECTED', 'WAITING_REQUESTER', 'HOLD', 'WAITING_HEAD', 'SENT_BACK', 'IN_PROGRESS'],
    by: 'REQUESTER',
  }, // BR-19
};

export function actorOf(action: TicketAction): Actor {
  return MACHINE[action].by;
}

/**
 * The status after an action, or null when the action is not allowed from this status.
 * `requesterIsHead` is true when the Requester decides for the assignee (BR-13): approving the time then skips
 * the head step.
 */
export function transition(status: TicketStatus, action: TicketAction, requesterIsHead = false): TicketStatus | null {
  if (!MACHINE[action].from.includes(status)) return null;
  switch (action) {
    case 'ESTIMATE':
      return 'WAITING_REQUESTER';
    case 'REJECT':
      return 'REJECTED';
    case 'APPROVE_TIME':
      return requesterIsHead ? 'IN_PROGRESS' : 'WAITING_HEAD';
    case 'DECLINE_TIME':
      return 'HOLD';
    case 'HEAD_APPROVE':
      return 'IN_PROGRESS';
    case 'HEAD_DECLINE':
      return 'SENT_BACK';
    case 'RESEND':
    case 'REASSIGN':
      return 'WAITING_ESTIMATE';
    case 'CANCEL':
      return 'CANCELLED';
  }
}

/** BR-22: the first rule that matches decides the Task status. */
export function taskStatus(statuses: readonly (TicketStatus | 'DONE')[]): TaskStatus {
  const live = statuses.filter((s) => s !== 'CANCELLED');
  if (live.length === 0) return 'CANCELLED';
  if (live.every((s) => s === 'DONE')) return 'DONE';
  if (live.some((s) => s === 'IN_PROGRESS')) return 'IN_PROGRESS';
  if (live.every((s) => s === 'WAITING_REQUESTER' || s === 'WAITING_HEAD')) return 'WAITING_APPROVAL';
  return 'PENDING';
}

/** BR-27: a Task is open while it is neither done nor cancelled. */
export function isOpenTask(statuses: readonly (TicketStatus | 'DONE')[]): boolean {
  const s = taskStatus(statuses);
  return s !== 'DONE' && s !== 'CANCELLED';
}

/** BR-8: the plain edit is open while no live Ticket has ever had an estimate. */
export function canEditTask(tickets: readonly { status: TicketStatus; everEstimated: boolean }[]): boolean {
  const live = tickets.filter((t) => t.status !== 'CANCELLED');
  return live.length > 0 && live.every((t) => t.status === 'WAITING_ESTIMATE' && !t.everEstimated);
}

/** BR-23: whose turn a Ticket is. */
export function turnOf(status: TicketStatus): Actor | null {
  switch (status) {
    case 'WAITING_ESTIMATE':
    case 'HOLD':
    case 'IN_PROGRESS':
      return 'ASSIGNEE';
    case 'WAITING_REQUESTER':
    case 'REJECTED':
    case 'SENT_BACK':
      return 'REQUESTER';
    case 'WAITING_HEAD':
      return 'HEAD';
    case 'CANCELLED':
      return null;
  }
}

export interface TicketView {
  status: TicketStatus;
  requesterUserId: string;
  assigneeUserId: string;
  /** heads who decided on this Ticket (participants with role HEAD) */
  decidedHeads: readonly string[];
}

/**
 * Which list a Ticket belongs to for a user (BR-23, BR-24). `isHeadNow` is whether the user decides for the
 * assignee now (from the chart). A cancelled Ticket is in neither list.
 */
export function listFor(t: TicketView, userId: string, isHeadNow: boolean): 'TODO' | 'FOLLOW_UP' | null {
  const turn = turnOf(t.status);
  if (turn === null) return null;
  if (turn === 'ASSIGNEE' && t.assigneeUserId === userId) return 'TODO';
  if (turn === 'REQUESTER' && t.requesterUserId === userId) return 'TODO';
  if (turn === 'HEAD' && isHeadNow) return 'TODO';
  const involved = t.requesterUserId === userId || t.assigneeUserId === userId || t.decidedHeads.includes(userId);
  return involved ? 'FOLLOW_UP' : null;
}

/** BR-5: the due date must be later than the moment it is saved. */
export function validDue(dueAt: Date, now: Date): boolean {
  return dueAt.getTime() > now.getTime();
}

export type EstimateResult = { ok: true; minutes: number } | { ok: false };

/** BR-9: whole hours and whole minutes 0–59, no maximum, total above zero; stored as minutes (design T4). */
export function estimateMinutes(hours: unknown, minutes: unknown): EstimateResult {
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return { ok: false };
  const h = hours as number;
  const m = minutes as number;
  if (h < 0 || m < 0 || m > 59) return { ok: false };
  const total = h * 60 + m;
  if (total <= 0 || !Number.isSafeInteger(total) || total > 2_147_483_647) return { ok: false };
  return { ok: true, minutes: total };
}

export function normaliseText(text: unknown): string {
  return typeof text === 'string' ? text.trim() : '';
}

export type FieldProblem = 'REQUIRED' | 'TOO_LONG' | 'INVALID' | 'IN_PAST';

export interface TaskFieldsInput {
  title?: unknown;
  details?: unknown;
  priority?: unknown;
  dueAt?: unknown;
}

export interface TaskFields {
  title?: string;
  details?: string;
  priority?: TaskPriority;
  dueAt?: Date | null;
}

/**
 * BR-3 to BR-5. `creating` requires title and details; otherwise only fields present are checked. A due date of
 * null or '' clears it. Returns the clean fields or the problems per field.
 */
export function checkTaskFields(input: TaskFieldsInput, creating: boolean, now: Date): { fields: TaskFields; problems: Record<string, FieldProblem> } {
  const fields: TaskFields = {};
  const problems: Record<string, FieldProblem> = {};
  if (creating || input.title !== undefined) {
    const t = normaliseText(input.title);
    if (!t) problems.title = 'REQUIRED';
    else if (t.length > MAX_TITLE_LENGTH) problems.title = 'TOO_LONG';
    else fields.title = t;
  }
  if (creating || input.details !== undefined) {
    const d = normaliseText(input.details);
    if (!d) problems.details = 'REQUIRED';
    else if (d.length > MAX_DETAILS_LENGTH) problems.details = 'TOO_LONG';
    else fields.details = d;
  }
  if (input.priority !== undefined && input.priority !== null) {
    if (!PRIORITIES.includes(input.priority as TaskPriority)) problems.priority = 'INVALID';
    else fields.priority = input.priority as TaskPriority;
  } else if (creating) {
    fields.priority = DEFAULT_PRIORITY;
  }
  if (input.dueAt !== undefined) {
    if (input.dueAt === null || input.dueAt === '') fields.dueAt = null;
    else {
      const d = typeof input.dueAt === 'string' ? new Date(input.dueAt) : null;
      if (!d || Number.isNaN(d.getTime())) problems.dueAt = 'INVALID';
      else if (!validDue(d, now)) problems.dueAt = 'IN_PAST';
      else fields.dueAt = d;
    }
  }
  return { fields, problems };
}

/** BR-6: assignees are distinct, at least one, at most MAX_ASSIGNEES, and never the Requester. */
export function checkAssignees(ids: readonly string[], requesterUserId: string): 'ASSIGNEE_REQUIRED' | 'ASSIGNEE_DUPLICATE' | 'ASSIGNEE_IS_REQUESTER' | 'TOO_MANY_ASSIGNEES' | null {
  if (ids.length === 0) return 'ASSIGNEE_REQUIRED';
  if (ids.length > MAX_ASSIGNEES) return 'TOO_MANY_ASSIGNEES';
  if (new Set(ids).size !== ids.length) return 'ASSIGNEE_DUPLICATE';
  if (ids.includes(requesterUserId)) return 'ASSIGNEE_IS_REQUESTER';
  return null;
}
