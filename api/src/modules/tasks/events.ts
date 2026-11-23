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
