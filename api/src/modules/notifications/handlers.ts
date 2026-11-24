import { onceFor, type EventBus } from '../../shared/events/event-bus.ts';
import type { Tx } from '../../shared/db.ts';
import {
  activeExecutives,
  headOfMember,
  INVITATION_CREATED,
  MEMBER_ROLES_CHANGED,
  type InvitationCreatedV1,
  type MemberRolesChangedV1,
} from '../organizations/contracts.ts';
import { PROJECT_POSITIONS_CHANGED, type ProjectPositionsChangedV1 } from '../projects/contracts.ts';
import {
  TASK_DUE_REMINDER,
  TASK_REMINDED,
  TICKET_CANCELLED,
  TICKET_CHANGED,
  turnOf,
  type TaskDueReminderV1,
  type TaskRemindedV1,
  type TicketCancelledV1,
  type TicketChangedV1,
} from '../tasks/contracts.ts';
import { headRecipients, stepTarget } from './domain/recipients.ts';
import { emitLive, type LiveNotification } from './live.ts';
import { insertNotifications, type NewNotification } from './store.ts';

/**
 * One subscriber per event (REQ-008 design T1). Each writes its notifications inside `onceFor`, so a redelivered
 * event adds nothing, then sends them live after the commit (design T4).
 */
async function deliver(eventId: string, consumer: string, organizationId: string, build: (tx: Tx) => Promise<NewNotification[]>) {
  let live: LiveNotification[] = [];
  const done = await onceFor(eventId, `notifications.${consumer}`, organizationId, async (tx) => {
    live = await insertNotifications(tx, await build(tx));
  });
  if (done) emitLive(live);
}

/** The head now, or the active executives when the head is the executives (REQ-005 BR-12). */
async function headIds(tx: Tx, organizationId: string, assigneeUserId: string, actorUserId: string): Promise<string[]> {
  const head = await headOfMember(tx, organizationId, assigneeUserId);
  const executives = head.kind === 'EXECUTIVES' ? await activeExecutives(tx, organizationId) : [];
  return headRecipients(head, executives, actorUserId, assigneeUserId);
}

export function subscribeNotifications(events: EventBus): void {
  // BR-3, BR-4, BR-5: a step that is now someone's turn, the same rule as Todo (design T2, S1)
  events.subscribe<TicketChangedV1>(TICKET_CHANGED, 'notifications', async (event) => {
    const e = event.payload;
    if (e.requesterUserId === undefined) return; // written before REQ-008: not enough to tell whose turn it is
    await deliver(event.id, 'ticket-step', e.organizationId, async (tx) => {
      const target = stepTarget(e, turnOf);
      const data = { taskId: e.taskId, taskTitle: e.taskTitle, ticketId: e.ticketId, assigneeUserId: e.assigneeUserId, action: e.action, to: e.to };
      const one = (type: NewNotification['type'], userIds: string[]) =>
        userIds.map((userId) => ({ organizationId: e.organizationId, userId, type, data, actorUserId: e.actorUserId }));
      if (target.kind === 'USERS') return one(target.type, target.userIds);
      if (target.kind === 'HEAD') return one('TICKET_STEP', await headIds(tx, e.organizationId, e.assigneeUserId, e.actorUserId));
      return [];
    });
  });

  // BR-4a: a cancelled Ticket, by the Requester or by closing the project, one per Ticket (design S2)
  events.subscribe<TicketCancelledV1>(TICKET_CANCELLED, 'notifications', async (event) => {
    const e = event.payload;
    await deliver(event.id, 'ticket-cancelled', e.organizationId, async () =>
      e.assigneeUserId === e.actorUserId
        ? []
        : [{ organizationId: e.organizationId, userId: e.assigneeUserId, type: 'TICKET_CANCELLED', data: { taskId: e.taskId, taskTitle: e.taskTitle ?? '', ticketId: e.ticketId, reason: e.reason }, actorUserId: e.actorUserId }],
    );
  });

  // BR-7, BR-8: the Requester reminded the assignee (to estimate) or the head (to approve)
  events.subscribe<TaskRemindedV1>(TASK_REMINDED, 'notifications', async (event) => {
    const e = event.payload;
    await deliver(event.id, 'reminded', e.organizationId, async (tx) => {
      const userIds = e.target === 'ASSIGNEE' ? [e.assigneeUserId].filter((u) => u !== e.actorUserId) : await headIds(tx, e.organizationId, e.assigneeUserId, e.actorUserId);
      const data = { taskId: e.taskId, taskTitle: e.taskTitle, ticketId: e.ticketId, assigneeUserId: e.assigneeUserId, target: e.target };
      return userIds.map((userId) => ({ organizationId: e.organizationId, userId, type: 'REMINDER' as const, data, actorUserId: e.actorUserId }));
    });
  });

  // BR-6a: due today at 08:00, and 30 minutes before, to assignees of unfinished Tickets (design S3)
  events.subscribe<TaskDueReminderV1>(TASK_DUE_REMINDER, 'notifications', async (event) => {
    const e = event.payload;
    await deliver(event.id, 'due', e.organizationId, async () =>
      [...new Set(e.assigneeUserIds)].map((userId) => ({ organizationId: e.organizationId, userId, type: e.kind, data: { taskId: e.taskId, taskTitle: e.taskTitle, dueAt: e.dueAt }, actorUserId: null })),
    );
  });

  // BR-6: roles changed
  events.subscribe<MemberRolesChangedV1>(MEMBER_ROLES_CHANGED, 'notifications', async (event) => {
    const e = event.payload;
    await deliver(event.id, 'roles', e.organizationId, async () =>
      e.userId === e.actorUserId ? [] : [{ organizationId: e.organizationId, userId: e.userId, type: 'ROLES_CHANGED', data: { roles: e.roles }, actorUserId: e.actorUserId }],
    );
  });

  // BR-6: set as or removed from a project position
  events.subscribe<ProjectPositionsChangedV1>(PROJECT_POSITIONS_CHANGED, 'notifications', async (event) => {
    const e = event.payload;
    await deliver(event.id, 'positions', e.organizationId, async () =>
      e.changes
        .filter((c) => c.userId !== e.actorUserId)
        .map((c) => ({
          organizationId: e.organizationId,
          userId: c.userId,
          type: 'POSITION_CHANGED' as const,
          data: { projectId: e.projectId, projectCode: e.projectCode, projectName: e.projectName, position: c.position, change: c.change },
          actorUserId: e.actorUserId,
        })),
    );
  });

  // BR-2, BR-6: an invitation follows the account into every organisation (design T3); no account, nobody to tell
  events.subscribe<InvitationCreatedV1>(INVITATION_CREATED, 'notifications', async (event) => {
    const e = event.payload;
    await deliver(event.id, 'invited', e.organizationId, async () =>
      e.invitedUserId
        ? [{ organizationId: null, userId: e.invitedUserId, type: 'INVITED', data: { invitationId: e.invitationId, organizationId: e.organizationId, organizationName: e.organizationName }, actorUserId: e.actorUserId }]
        : [],
    );
  });
}
