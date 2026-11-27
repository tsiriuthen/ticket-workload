/**
 * Who is told about a Ticket step (REQ-008 BR-3, BR-5). Pure: the turn rule comes from tasks (design T2), the head
 * is looked up by the caller only when the step is the head's.
 */
import type { Actor, TicketStatus } from '../../tasks/contracts.ts';

export interface StepFacts {
  to: string;
  assigneeUserId: string;
  requesterUserId: string;
  transferToUserId: string | null;
  actorUserId: string;
  taskAllDone: boolean;
}

export type StepTarget =
  | { kind: 'USERS'; type: 'TICKET_STEP' | 'TASK_ALL_DONE'; userIds: string[] }
  | { kind: 'HEAD' }
  | { kind: 'NONE' };

/** `turnOf` is passed in so this file stays pure and testable without the tasks module. */
export function stepTarget(f: StepFacts, turnOf: (s: TicketStatus) => Actor | null): StepTarget {
  const without = (ids: (string | null)[]) => ids.filter((u): u is string => !!u && u !== f.actorUserId); // BR-5
  if (f.to === 'DONE') {
    // REQ-006 BR-25: a Task with all work done waits for the Requester's Mark as Done
    const ids = f.taskAllDone ? without([f.requesterUserId]) : [];
    return ids.length ? { kind: 'USERS', type: 'TASK_ALL_DONE', userIds: ids } : { kind: 'NONE' };
  }
  const turn = turnOf(f.to as TicketStatus);
  if (turn === 'HEAD') return { kind: 'HEAD' };
  const who = turn === 'ASSIGNEE' ? f.assigneeUserId : turn === 'REQUESTER' ? f.requesterUserId : turn === 'TRANSFER_TARGET' ? f.transferToUserId : null;
  const ids = without([who]);
  return ids.length ? { kind: 'USERS', type: 'TICKET_STEP', userIds: ids } : { kind: 'NONE' };
}

/** The head now, or every active executive when the head is the executives; never the actor or the assignee. */
export function headRecipients(head: { kind: 'USER'; userId: string } | { kind: 'EXECUTIVES' }, executives: string[], actorUserId: string, assigneeUserId: string): string[] {
  const ids = head.kind === 'USER' ? [head.userId] : executives;
  return [...new Set(ids)].filter((u) => u !== actorUserId && u !== assigneeUserId);
}

/** REQ-008 BR-13: notifications older than this are not shown and are removed. */
export const KEEP_DAYS = 30;

export function keepSince(now: Date): Date {
  return new Date(now.getTime() - KEEP_DAYS * 86_400_000);
}
