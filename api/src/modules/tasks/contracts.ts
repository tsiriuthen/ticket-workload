/** Events the tasks module offers other modules (REQ-008 will subscribe to the cancellation). */
export {
  TASK_DUE_REMINDER,
  TASK_REMINDED,
  TICKET_CANCELLED,
  TICKET_CHANGED,
  type TaskDueReminderV1,
  type TaskRemindedV1,
  type TicketCancelledV1,
  type TicketChangedV1,
} from './events.ts';

/** Whose turn a Ticket step is, the same rule as Todo (REQ-008 design T2). A pure function. */
export { turnOf, type Actor, type TicketStatus } from './domain/tasks.ts';
