/**
 * Task and Ticket rules (REQ-005 v5, REQ-006). Pure functions; the routes load the data, run the compare-and-set
 * update and write history, participants and events (design.md of each change, Rules in code).
 */

export type TicketStatus =
  | 'WAITING_ESTIMATE'
  | 'REJECTED'
  | 'WAITING_REQUESTER'
  | 'HOLD'
  | 'WAITING_HEAD'
  | 'SENT_BACK'
  | 'WAITING_START'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'RECHECK'
  | 'DONE'
  | 'WAITING_TRANSFER'
  | 'CANCELLED';

export type TaskPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export const PRIORITIES: readonly TaskPriority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
export const DEFAULT_PRIORITY: TaskPriority = 'NORMAL'; // REQ-005 BR-4

/** REQ-005 v5 BR-22, REQ-006 BR-21. */
export type TaskStatus = 'CANCELLED' | 'DONE' | 'ALL_DONE' | 'IN_PROGRESS' | 'WAITING_APPROVAL' | 'PENDING';

export type TicketAction =
  | 'ESTIMATE'
  | 'REJECT'
  | 'APPROVE_TIME'
  | 'DECLINE_TIME'
  | 'HEAD_APPROVE'
  | 'HEAD_DECLINE'
  | 'RESEND'
  | 'REASSIGN'
  | 'START'
  | 'SUBMIT'
  | 'ACCEPT'
  | 'RETURN'
  | 'RESTART'
  | 'REQUEST_TRANSFER'
  | 'ACCEPT_TRANSFER'
  | 'DECLINE_TRANSFER'
  | 'CANCEL_TRANSFER'
  | 'CANCEL';

/** Who may press an action: the assignee, the Requester, the assignee's head now, or the person asked to take it. */
export type Actor = 'ASSIGNEE' | 'REQUESTER' | 'HEAD' | 'TRANSFER_TARGET';

// Proposed lengths (REQ-005 design T5) and REQ-006 BR-4, BR-7.
export const MAX_TITLE_LENGTH = 200;
export const MAX_DETAILS_LENGTH = 10_000;
export const MAX_REASON_LENGTH = 1_000;
export const MAX_ASSIGNEES = 50;
export const MAX_SOLUTION_LENGTH = 500;
export const MAX_NOTE_LENGTH = 500;

/** Steps from which a Ticket can be transferred (REQ-006 BR-11). */
export const TRANSFERABLE: readonly TicketStatus[] = ['WAITING_ESTIMATE', 'WAITING_START', 'IN_PROGRESS', 'RECHECK'];

/** The whole Ticket state machine (design tables of REQ-005 and REQ-006). */
const MACHINE: Record<TicketAction, { from: readonly TicketStatus[]; by: Actor }> = {
  ESTIMATE: { from: ['WAITING_ESTIMATE', 'HOLD'], by: 'ASSIGNEE' }, // REQ-005 BR-9, BR-11; no reject from Hold (S4)
  REJECT: { from: ['WAITING_ESTIMATE'], by: 'ASSIGNEE' }, // REQ-005 BR-10
  APPROVE_TIME: { from: ['WAITING_REQUESTER'], by: 'REQUESTER' }, // REQ-005 BR-11
  DECLINE_TIME: { from: ['WAITING_REQUESTER'], by: 'REQUESTER' }, // REQ-005 BR-11
  HEAD_APPROVE: { from: ['WAITING_HEAD'], by: 'HEAD' }, // REQ-005 BR-12, BR-16 (v5)
  HEAD_DECLINE: { from: ['WAITING_HEAD'], by: 'HEAD' }, // REQ-005 BR-17
  RESEND: { from: ['REJECTED', 'SENT_BACK'], by: 'REQUESTER' }, // REQ-005 BR-18
  REASSIGN: { from: ['REJECTED', 'SENT_BACK'], by: 'REQUESTER' }, // REQ-005 BR-18
  START: { from: ['WAITING_START'], by: 'ASSIGNEE' }, // REQ-006 BR-2
  SUBMIT: { from: ['IN_PROGRESS'], by: 'ASSIGNEE' }, // REQ-006 BR-4
  ACCEPT: { from: ['SUBMITTED'], by: 'REQUESTER' }, // REQ-006 BR-6
  RETURN: { from: ['SUBMITTED'], by: 'REQUESTER' }, // REQ-006 BR-7
  RESTART: { from: ['RECHECK'], by: 'ASSIGNEE' }, // REQ-006 BR-8
  REQUEST_TRANSFER: { from: TRANSFERABLE, by: 'ASSIGNEE' }, // REQ-006 BR-11, BR-12
  ACCEPT_TRANSFER: { from: ['WAITING_TRANSFER'], by: 'TRANSFER_TARGET' }, // REQ-006 BR-12
  DECLINE_TRANSFER: { from: ['WAITING_TRANSFER'], by: 'TRANSFER_TARGET' }, // REQ-006 BR-12
  CANCEL_TRANSFER: { from: ['WAITING_TRANSFER'], by: 'ASSIGNEE' }, // REQ-006 BR-12
  CANCEL: {
    from: ['WAITING_ESTIMATE', 'REJECTED', 'WAITING_REQUESTER', 'HOLD', 'WAITING_HEAD', 'SENT_BACK', 'WAITING_START', 'IN_PROGRESS', 'SUBMITTED', 'RECHECK', 'WAITING_TRANSFER'],
    by: 'REQUESTER',
  }, // REQ-005 BR-19, REQ-006 BR-24
};

export const ALL_ACTIONS = Object.keys(MACHINE) as TicketAction[];

export function actorOf(action: TicketAction): Actor {
  return MACHINE[action].by;
}

/** REQ-006 BR-12: where a Ticket goes when the transfer is accepted. */
export function afterTransfer(from: TicketStatus): TicketStatus {
  if (from === 'WAITING_START' || from === 'IN_PROGRESS') return 'WAITING_START';
  return from; // WAITING_ESTIMATE and RECHECK keep their step
}

/**
 * The status after an action, or null when the action is not allowed from this status.
 * - `requesterIsHead`: the Requester decides for the assignee (REQ-005 BR-13), so approving the time skips the head step
 * - `transferFrom`: the step remembered when the transfer was asked for
 */
export function transition(status: TicketStatus, action: TicketAction, requesterIsHead = false, transferFrom: TicketStatus | null = null): TicketStatus | null {
  if (!MACHINE[action].from.includes(status)) return null;
  switch (action) {
    case 'ESTIMATE':
      return 'WAITING_REQUESTER';
    case 'REJECT':
      return 'REJECTED';
    case 'APPROVE_TIME':
      return requesterIsHead ? 'WAITING_START' : 'WAITING_HEAD';
    case 'DECLINE_TIME':
      return 'HOLD';
    case 'HEAD_APPROVE':
      return 'WAITING_START';
    case 'HEAD_DECLINE':
      return 'SENT_BACK';
    case 'RESEND':
    case 'REASSIGN':
      return 'WAITING_ESTIMATE';
    case 'START':
    case 'RESTART':
      return 'IN_PROGRESS';
    case 'SUBMIT':
      return 'SUBMITTED';
    case 'ACCEPT':
      return 'DONE';
    case 'RETURN':
      return 'RECHECK';
    case 'REQUEST_TRANSFER':
      return 'WAITING_TRANSFER';
    case 'ACCEPT_TRANSFER':
      return transferFrom ? afterTransfer(transferFrom) : null;
    case 'DECLINE_TRANSFER':
    case 'CANCEL_TRANSFER':
      return transferFrom;
    case 'CANCEL':
      return 'CANCELLED';
  }
}

/** REQ-006 BR-19: a Ticket that is neither done nor cancelled. */
export function isLive(status: TicketStatus): boolean {
  return status !== 'CANCELLED' && status !== 'DONE';
}

const WORKING: readonly TicketStatus[] = ['WAITING_START', 'IN_PROGRESS', 'SUBMITTED', 'RECHECK'];

/** REQ-005 v5 BR-22, REQ-006 BR-21: the first rule that matches decides the Task status. */
export function taskStatus(statuses: readonly TicketStatus[], markedDone = false): TaskStatus {
  const notCancelled = statuses.filter((s) => s !== 'CANCELLED');
  if (notCancelled.length === 0) return 'CANCELLED';
  if (markedDone) return 'DONE';
  if (notCancelled.every((s) => s === 'DONE')) return 'ALL_DONE';
  if (notCancelled.some((s) => WORKING.includes(s))) return 'IN_PROGRESS';
  const live = notCancelled.filter(isLive);
  if (live.every((s) => s === 'WAITING_REQUESTER' || s === 'WAITING_HEAD')) return 'WAITING_APPROVAL';
  return 'PENDING';
}

/** REQ-005 v5 BR-27: a Task is open while it is neither done (marked) nor cancelled. */
export function isOpenTask(statuses: readonly TicketStatus[], markedDone = false): boolean {
  const s = taskStatus(statuses, markedDone);
  return s !== 'DONE' && s !== 'CANCELLED';
}

/** REQ-006 BR-16: Tickets may be added while the Task is neither done nor cancelled. */
export function canAddTickets(statuses: readonly TicketStatus[], markedDone: boolean): boolean {
  return isOpenTask(statuses, markedDone);
}

/** REQ-005 BR-8: the plain edit is open while no live Ticket has ever had an estimate. */
export function canEditTask(tickets: readonly { status: TicketStatus; everEstimated: boolean }[]): boolean {
  const live = tickets.filter((t) => t.status !== 'CANCELLED');
  return live.length > 0 && live.every((t) => t.status === 'WAITING_ESTIMATE' && !t.everEstimated);
}

/** REQ-005 BR-23, REQ-006 BR-25: whose turn a Ticket is. */
export function turnOf(status: TicketStatus): Actor | null {
  switch (status) {
    case 'WAITING_ESTIMATE':
    case 'HOLD':
    case 'WAITING_START':
    case 'IN_PROGRESS':
    case 'RECHECK':
      return 'ASSIGNEE';
    case 'WAITING_REQUESTER':
    case 'REJECTED':
    case 'SENT_BACK':
    case 'SUBMITTED':
      return 'REQUESTER';
    case 'WAITING_HEAD':
      return 'HEAD';
    case 'WAITING_TRANSFER':
      return 'TRANSFER_TARGET';
    case 'DONE':
    case 'CANCELLED':
      return null;
  }
}

export interface TicketView {
  status: TicketStatus;
  requesterUserId: string;
  assigneeUserId: string;
  /** heads who decided on this Ticket */
  decidedHeads: readonly string[];
  /** while waiting for a transfer: the person asked */
  transferToUserId?: string | null;
}

/**
 * Which list a Ticket belongs to for a user (REQ-005 BR-23, BR-24, REQ-006 BR-25). `isHeadNow` is whether the user
 * decides for the assignee now (from the chart). Done and cancelled Tickets are in neither list.
 */
export function listFor(t: TicketView, userId: string, isHeadNow: boolean): 'TODO' | 'FOLLOW_UP' | null {
  const turn = turnOf(t.status);
  if (turn === null) return null;
  if (turn === 'ASSIGNEE' && t.assigneeUserId === userId) return 'TODO';
  if (turn === 'REQUESTER' && t.requesterUserId === userId) return 'TODO';
  if (turn === 'HEAD' && isHeadNow) return 'TODO';
  if (turn === 'TRANSFER_TARGET' && t.transferToUserId === userId) return 'TODO';
  const involved = t.requesterUserId === userId || t.assigneeUserId === userId || t.decidedHeads.includes(userId);
  return involved ? 'FOLLOW_UP' : null;
}

export type TextProblem = 'REQUIRED' | 'TOO_LONG';

/** REQ-006 BR-4, BR-7: a solution or a note is 1 to `max` characters after trimming. */
export function checkText(text: unknown, max: number): { ok: true; text: string } | { ok: false; problem: TextProblem } {
  const t = typeof text === 'string' ? text.trim() : '';
  if (!t) return { ok: false, problem: 'REQUIRED' };
  if (t.length > max) return { ok: false, problem: 'TOO_LONG' };
  return { ok: true, text: t };
}

/** REQ-005 BR-5: the due date must be later than the moment it is saved. */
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
