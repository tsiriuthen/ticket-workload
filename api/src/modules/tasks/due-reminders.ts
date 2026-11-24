import { bindOrg, prisma } from '../../shared/db.ts';
import { publish } from '../../shared/events/event-bus.ts';
import { dueKinds, dueWindow } from './domain/reminders.ts';
import { TASK_DUE_REMINDER, type TaskDueReminderV1 } from './events.ts';

/**
 * REQ-008 BR-6a, design T5: every minute, find Tasks due today or within 30 minutes that still have unfinished
 * Tickets (design S3), and send each reminder once. The scan reads every organisation (policies *_due_job_read);
 * each reminder is then written in its own organisation's transaction, where the `TaskDueReminder` primary key
 * makes a second run, or a second process, send nothing.
 */
export async function runDueReminders(now = new Date()): Promise<number> {
  const { from, to } = dueWindow(now);
  const tasks = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.job', 'due-reminders', true)`;
    return tx.task.findMany({
      where: { dueAt: { gte: from, lt: to }, markedDoneAt: null, tickets: { some: { status: { notIn: ['DONE', 'CANCELLED'] } } } },
      select: { id: true, organizationId: true, title: true, dueAt: true, tickets: { where: { status: { notIn: ['DONE', 'CANCELLED'] } }, select: { assigneeUserId: true } } },
    });
  });

  let sent = 0;
  for (const task of tasks) {
    const dueAt = task.dueAt!;
    for (const kind of dueKinds(dueAt, now)) {
      const inserted = await prisma.$transaction(async (tx) => {
        await bindOrg(tx, task.organizationId);
        const { count } = await tx.taskDueReminder.createMany({ data: [{ taskId: task.id, organizationId: task.organizationId, kind, dueAt }], skipDuplicates: true });
        if (count === 0) return false; // already sent for this due date
        const payload: TaskDueReminderV1 = {
          organizationId: task.organizationId,
          taskId: task.id,
          taskTitle: task.title,
          kind,
          dueAt: dueAt.toISOString(),
          assigneeUserIds: [...new Set(task.tickets.map((t) => t.assigneeUserId))],
        };
        await publish(tx, { organizationId: task.organizationId, type: TASK_DUE_REMINDER, aggregateId: task.id, payload });
        return true;
      });
      if (inserted) sent++;
    }
  }
  return sent;
}
