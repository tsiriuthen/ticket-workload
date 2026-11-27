/** Events the tasks module publishes. Exported to other modules through contracts.ts. */

/** A Ticket was cancelled by the Requester or because its project was closed (REQ-005 BR-19, BR-27, design T3). */
export const TICKET_CANCELLED = 'task.ticket-cancelled.v1';

export interface TicketCancelledV1 {
  organizationId: string;
  taskId: string;
  ticketId: string;
  assigneeUserId: string;
  actorUserId: string;
  reason: 'REQUESTER' | 'PROJECT_CLOSED';
  at: string; // ISO 8601, UTC
  /** REQ-008 (additive), shown in the notification; missing on events written before REQ-008 */
  taskTitle?: string;
}

/** Every Ticket step (REQ-006 design T3), so REQ-008 can notify, e.g. the Requester on submit and the person asked on a transfer. */
export const TICKET_CHANGED = 'task.ticket-changed.v1';

export interface TicketChangedV1 {
  organizationId: string;
  taskId: string;
  ticketId: string;
  /** the assignee after the step */
  assigneeUserId: string;
  actorUserId: string;
  action: string;
  from: string;
  to: string;
  at: string; // ISO 8601, UTC
  // REQ-008 (additive): who to tell without reading the tasks tables
  requesterUserId: string;
  /** the person asked, while the Ticket waits for a transfer */
  transferToUserId: string | null;
  taskTitle: string;
  /** every Ticket that is not cancelled is done, so the Requester can press Mark as Done */
  taskAllDone: boolean;
}

/** The Requester reminded someone (REQ-008 BR-7, BR-8). */
export const TASK_REMINDED = 'task.reminded.v1';

export interface TaskRemindedV1 {
  organizationId: string;
  taskId: string;
  ticketId: string;
  taskTitle: string;
  /** ASSIGNEE: the assignee is reminded to estimate; HEAD: the head is reminded to approve */
  target: 'ASSIGNEE' | 'HEAD';
  assigneeUserId: string;
  actorUserId: string;
  at: string;
}

/** A Task is due today, or due within 30 minutes (REQ-008 BR-6a), sent once per Task, kind and due time. */
export const TASK_DUE_REMINDER = 'task.due-reminder.v1';

export interface TaskDueReminderV1 {
  organizationId: string;
  taskId: string;
  taskTitle: string;
  kind: 'DUE_TODAY' | 'DUE_SOON';
  dueAt: string;
  /** assignees of the Task's unfinished Tickets */
  assigneeUserIds: string[];
}
