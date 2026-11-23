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
}
