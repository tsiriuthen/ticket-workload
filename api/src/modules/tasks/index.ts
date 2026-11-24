import { onceFor, publish } from '../../shared/events/event-bus.ts';
import type { AppModule } from '../../shared/module.ts';
import { PROJECT_STATUS_CHANGED, type ProjectStatusChangedV1 } from '../projects/contracts.ts';
import { runDueReminders } from './due-reminders.ts';
import { TICKET_CANCELLED, type TicketCancelledV1 } from './events.ts';
import { taskRoutes } from './tasks.routes.ts';
import { workloadRoutes } from './workload.routes.ts';

/**
 * Tasks and Tickets (REQ-005): opening work, estimates, two-step approval, revisions, Todo and Follow up.
 * Owns Task, TaskRevision, Ticket, TaskParticipant and TaskHistory.
 */
export const tasksModule: AppModule = {
  name: 'tasks',
  register(server, { events }) {
    server.route(taskRoutes);
    server.route(workloadRoutes); // REQ-007

    // REQ-008 design T5: the due-date job, every minute, only in a started server (tests inject without starting)
    let dueTimer: NodeJS.Timeout | undefined;
    const runDue = () => runDueReminders().catch((err) => server.logger.error(err, 'due-date reminders failed'));
    server.events.on('start', () => {
      dueTimer = setInterval(runDue, 60_000);
    });
    server.events.on('stop', () => clearInterval(dueTimer));

    // REQ-005 BR-27: closing a project cancels every Ticket of it that is not cancelled, with one history entry per
    // Task. Idempotent through onceFor; each Ticket is updated only from its status as read (design, Concurrency).
    events.subscribe<ProjectStatusChangedV1>(PROJECT_STATUS_CHANGED, 'tasks', async (event) => {
      const { organizationId, projectId, to, actorUserId } = event.payload;
      if (to !== 'CLOSED') return;
      await onceFor(event.id, 'tasks.cancel-on-project-close', organizationId, async (tx) => {
        const open = await tx.ticket.findMany({ where: { organizationId, status: { notIn: ['CANCELLED', 'DONE'] }, task: { projectId } }, include: { task: { select: { title: true } } } }); // REQ-006 BR-22: done Tickets stay done
        const byTask = new Map<string, string[]>();
        for (const t of open) {
          const { count } = await tx.ticket.updateMany({ where: { id: t.id, status: t.status }, data: { status: 'CANCELLED' } });
          if (count === 0) continue;
          byTask.set(t.taskId, [...(byTask.get(t.taskId) ?? []), t.id]);
          const payload: TicketCancelledV1 = {
            organizationId,
            taskId: t.taskId,
            ticketId: t.id,
            assigneeUserId: t.assigneeUserId,
            actorUserId,
            reason: 'PROJECT_CLOSED',
            at: new Date().toISOString(),
            taskTitle: t.task.title,
          };
          await publish(tx, { organizationId, type: TICKET_CANCELLED, aggregateId: t.taskId, payload });
        }
        for (const [taskId, ticketIds] of byTask) {
          await tx.taskHistory.create({ data: { taskId, organizationId, actorUserId, action: 'CANCELLED_BY_PROJECT_CLOSE', details: { projectId, ticketIds } } });
        }
      });
    });
  },
};
