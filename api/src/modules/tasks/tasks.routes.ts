import type { ServerRoute } from '@hapi/hapi';
import { Prisma, type TaskHistoryAction } from '@prisma/client';
import Joi from 'joi';
import { requireActiveMember, type OrgClaims } from '../../shared/auth/jwt.ts';
import { withOrg, type Tx } from '../../shared/db.ts';
import { DomainError } from '../../shared/errors.ts';
import { publish } from '../../shared/events/event-bus.ts';
import { profilesOf } from '../accounts/contracts.ts';
import { activeMemberIds, approvableMembers, canApproveFor } from '../organizations/contracts.ts';
import { projectForTasks, projectLabels } from '../projects/contracts.ts';
import {
  actorOf,
  canEditTask,
  checkAssignees,
  checkTaskFields,
  estimateMinutes,
  listFor,
  MAX_REASON_LENGTH,
  normaliseText,
  taskStatus,
  transition,
  type TaskFields,
  type TicketAction,
  type TicketStatus,
} from './domain/tasks.ts';
import { TICKET_CANCELLED, type TicketCancelledV1 } from './events.ts';

// REQ-005: Tasks, Tickets, estimates, two-step approval, revisions, Todo and Follow up (design.md).

const ID = Joi.string().max(64);
const HEAD_DECISIONS: TaskHistoryAction[] = ['HEAD_APPROVED', 'HEAD_DECLINED'];

const taskInclude = { tickets: { orderBy: { createdAt: 'asc' } }, participants: true } satisfies Prisma.TaskInclude;
type LoadedTask = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;
type LoadedTicket = LoadedTask['tickets'][number];

async function loadTask(tx: Tx, organizationId: string, id: string): Promise<LoadedTask> {
  const t = await tx.task.findFirst({ where: { id, organizationId }, include: taskInclude });
  if (!t) throw new DomainError('TASK_NOT_FOUND', 404);
  return t;
}

/** Lock the Task row so two edits or resends never share a revision number (design, Concurrency). */
async function lockTask(tx: Tx, taskId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Task" WHERE "id" = ${taskId} FOR UPDATE`;
}

/**
 * BR-25: the Requester, assignees (current, replaced or cancelled), heads who decided, and the head a Ticket is
 * waiting for (design S6). Everyone else gets 404, so a Task's existence is not revealed.
 */
async function canRead(tx: Tx, organizationId: string, userId: string, task: LoadedTask): Promise<boolean> {
  if (task.participants.some((p) => p.userId === userId)) return true;
  const waiting = task.tickets.filter((t) => t.status === 'WAITING_HEAD').map((t) => t.assigneeUserId);
  if (waiting.length === 0) return false;
  return (await approvableMembers(tx, organizationId, userId, waiting)).size > 0;
}

async function record(tx: Tx, task: { id: string; organizationId: string }, ticketId: string | null, actorUserId: string | null, action: TaskHistoryAction, details: object = {}) {
  await tx.taskHistory.create({
    data: { taskId: task.id, ticketId, organizationId: task.organizationId, actorUserId, action, details: details as Prisma.InputJsonValue },
  });
}

async function addParticipant(tx: Tx, task: { id: string; organizationId: string }, userId: string, role: 'REQUESTER' | 'ASSIGNEE' | 'FORMER_ASSIGNEE' | 'HEAD') {
  await tx.taskParticipant.createMany({ data: [{ taskId: task.id, organizationId: task.organizationId, userId, role }], skipDuplicates: true });
}

function fieldError(problems: Record<string, string>): DomainError {
  return new DomainError('VALIDATION_FAILED', 400, { fields: problems });
}

/** Write a new revision with the changed fields (BR-8a). The caller holds the Task row lock. */
async function newRevision(tx: Tx, organizationId: string, taskId: string, fields: TaskFields, userId: string): Promise<number | null> {
  const t = await tx.task.findFirstOrThrow({ where: { id: taskId, organizationId } });
  const next = {
    title: fields.title ?? t.title,
    details: fields.details ?? t.details,
    priority: fields.priority ?? t.priority,
    dueAt: fields.dueAt !== undefined ? fields.dueAt : t.dueAt,
  };
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  if (next.title !== t.title) changes.title = { from: t.title, to: next.title };
  if (next.details !== t.details) changes.details = { from: t.details, to: next.details };
  if (next.priority !== t.priority) changes.priority = { from: t.priority, to: next.priority };
  if ((next.dueAt?.getTime() ?? null) !== (t.dueAt?.getTime() ?? null)) changes.dueAt = { from: t.dueAt, to: next.dueAt };
  if (Object.keys(changes).length === 0) return null;
  const revision = t.revision + 1;
  await tx.taskRevision.create({ data: { taskId, organizationId, revision, ...next, createdBy: userId } });
  await tx.task.update({ where: { id: taskId }, data: { revision, ...next } });
  await record(tx, t, null, userId, 'EDITED', { revision, changes });
  return revision;
}

/** Update the Ticket only from the status it was read in; a concurrent step or a double click gets 409 (design). */
async function compareAndSet(tx: Tx, ticket: LoadedTicket, data: Prisma.TicketUncheckedUpdateManyInput) {
  const { count } = await tx.ticket.updateMany({ where: { id: ticket.id, organizationId: ticket.organizationId, status: ticket.status }, data });
  if (count === 0) throw new DomainError('TICKET_STATE_CHANGED', 409);
}

async function cancelledEvent(tx: Tx, ticket: LoadedTicket, actorUserId: string, reason: TicketCancelledV1['reason']) {
  const payload: TicketCancelledV1 = {
    organizationId: ticket.organizationId,
    taskId: ticket.taskId,
    ticketId: ticket.id,
    assigneeUserId: ticket.assigneeUserId,
    actorUserId,
    reason,
    at: new Date().toISOString(),
  };
  await publish(tx, { organizationId: ticket.organizationId, type: TICKET_CANCELLED, aggregateId: ticket.taskId, payload });
}

interface StepBody {
  hours?: unknown;
  minutes?: unknown;
  reason?: unknown;
  userId?: unknown;
  title?: unknown;
  details?: unknown;
  priority?: unknown;
  dueAt?: unknown;
}

/** One Ticket step: who may press it, the next status, and what it writes (design, Rules in code and API). */
async function ticketStep(claims: OrgClaims, ticketId: string, action: TicketAction, body: StepBody) {
  const me = claims.sub;
  const org = claims.orgId;
  const now = new Date();
  return withOrg(me, org, async (tx) => {
    const found = await tx.ticket.findFirst({ where: { id: ticketId, organizationId: org }, select: { taskId: true } });
    if (!found) throw new DomainError('TICKET_NOT_FOUND', 404);
    if (action === 'RESEND' || action === 'REASSIGN') await lockTask(tx, found.taskId);
    const task = await loadTask(tx, org, found.taskId);
    const ticket = task.tickets.find((t) => t.id === ticketId)!;

    // Who presses it (BR-9 to BR-19); anyone not involved does not learn the Ticket exists (BR-25).
    const by = actorOf(action);
    const allowed =
      by === 'ASSIGNEE' ? ticket.assigneeUserId === me : by === 'REQUESTER' ? task.requesterUserId === me : await canApproveFor(tx, org, me, ticket.assigneeUserId);
    if (!allowed) {
      if (!(await canRead(tx, org, me, task))) throw new DomainError('TICKET_NOT_FOUND', 404);
      throw new DomainError('TASK_FORBIDDEN', 403);
    }
    // Nothing moves on in a closed project except cancelling (design T2).
    if (action !== 'CANCEL' && (await projectForTasks(tx, org, task.projectId)).closed) throw new DomainError('PROJECT_CLOSED', 409);

    const requesterIsHead = action === 'APPROVE_TIME' && (await canApproveFor(tx, org, task.requesterUserId, ticket.assigneeUserId));
    const to = transition(ticket.status as TicketStatus, action, requesterIsHead);
    if (!to) throw new DomainError('TICKET_STATE_CHANGED', 409);

    switch (action) {
      case 'ESTIMATE': {
        const est = estimateMinutes(body.hours, body.minutes);
        if (!est.ok) throw new DomainError('ESTIMATE_INVALID', 400);
        await compareAndSet(tx, ticket, { status: to, estimateMinutes: est.minutes, estimatedRevision: task.revision, everEstimated: true, reason: null });
        await record(tx, task, ticket.id, me, 'ESTIMATED', { minutes: est.minutes, revision: task.revision });
        break;
      }
      case 'REJECT': {
        const reason = normaliseText(body.reason);
        if (!reason) throw new DomainError('REJECT_REASON_REQUIRED', 400);
        if (reason.length > MAX_REASON_LENGTH) throw fieldError({ reason: 'TOO_LONG' });
        await compareAndSet(tx, ticket, { status: to, reason });
        await record(tx, task, ticket.id, me, 'REJECTED', { reason });
        break;
      }
      case 'APPROVE_TIME':
        await compareAndSet(tx, ticket, { status: to });
        await record(tx, task, ticket.id, me, 'TIME_APPROVED', { minutes: ticket.estimateMinutes });
        if (requesterIsHead) await record(tx, task, ticket.id, me, 'HEAD_SKIPPED'); // BR-13
        break;
      case 'DECLINE_TIME':
        await compareAndSet(tx, ticket, { status: to });
        await record(tx, task, ticket.id, me, 'TIME_DECLINED', { minutes: ticket.estimateMinutes });
        break;
      case 'HEAD_APPROVE':
        await compareAndSet(tx, ticket, { status: to, reason: null });
        await addParticipant(tx, task, me, 'HEAD');
        await record(tx, task, ticket.id, me, 'HEAD_APPROVED');
        break;
      case 'HEAD_DECLINE': {
        const reason = normaliseText(body.reason) || null; // design S5: optional
        if (reason && reason.length > MAX_REASON_LENGTH) throw fieldError({ reason: 'TOO_LONG' });
        await compareAndSet(tx, ticket, { status: to, reason });
        await addParticipant(tx, task, me, 'HEAD');
        await record(tx, task, ticket.id, me, 'HEAD_DECLINED', reason ? { reason } : {});
        break;
      }
      case 'RESEND': {
        const { fields, problems } = checkTaskFields(body, false, now);
        if (Object.keys(problems).length) throw fieldError(problems);
        await compareAndSet(tx, ticket, { status: to, estimateMinutes: null, estimatedRevision: null, reason: null });
        const revision = await newRevision(tx, org, task.id, fields, me); // BR-8, BR-8a
        await record(tx, task, ticket.id, me, 'RESENT', { revision: revision ?? task.revision });
        break;
      }
      case 'REASSIGN': {
        const userId = normaliseText(body.userId);
        if (!userId) throw new DomainError('ASSIGNEE_REQUIRED', 400);
        if (userId === task.requesterUserId) throw new DomainError('ASSIGNEE_IS_REQUESTER', 400);
        if (userId === ticket.assigneeUserId || task.tickets.some((t) => t.assigneeUserId === userId && t.status !== 'CANCELLED')) {
          throw new DomainError('ASSIGNEE_DUPLICATE', 400);
        }
        if (!(await activeMemberIds(tx, org, [userId])).has(userId)) throw new DomainError('ASSIGNEE_NOT_ACTIVE', 400);
        await compareAndSet(tx, ticket, { status: to, assigneeUserId: userId, estimateMinutes: null, estimatedRevision: null, everEstimated: false, reason: null });
        await tx.taskParticipant.deleteMany({ where: { taskId: task.id, userId: ticket.assigneeUserId, role: 'ASSIGNEE' } });
        await addParticipant(tx, task, ticket.assigneeUserId, 'FORMER_ASSIGNEE'); // BR-25: still reads the Task
        await addParticipant(tx, task, userId, 'ASSIGNEE');
        await record(tx, task, ticket.id, me, 'REASSIGNED', { from: ticket.assigneeUserId, to: userId });
        break;
      }
      case 'CANCEL':
        await compareAndSet(tx, ticket, { status: to });
        await record(tx, task, ticket.id, me, 'CANCELLED');
        await cancelledEvent(tx, ticket, me, 'REQUESTER'); // BR-19, for REQ-008 (design T3)
        break;
    }
    return { status: to };
  });
}

/** Actions the caller may press on each Ticket now, for the buttons on the details page. */
async function actionsFor(tx: Tx, organizationId: string, userId: string, task: LoadedTask, closed: boolean): Promise<Map<string, TicketAction[]>> {
  const headFor = await approvableMembers(
    tx,
    organizationId,
    userId,
    task.tickets.filter((t) => t.status === 'WAITING_HEAD').map((t) => t.assigneeUserId),
  );
  const all: TicketAction[] = ['ESTIMATE', 'REJECT', 'APPROVE_TIME', 'DECLINE_TIME', 'HEAD_APPROVE', 'HEAD_DECLINE', 'RESEND', 'REASSIGN', 'CANCEL'];
  const out = new Map<string, TicketAction[]>();
  for (const t of task.tickets) {
    out.set(
      t.id,
      all.filter((a) => {
        if (closed && a !== 'CANCEL') return false;
        if (transition(t.status as TicketStatus, a) === null) return false;
        const by = actorOf(a);
        return by === 'ASSIGNEE' ? t.assigneeUserId === userId : by === 'REQUESTER' ? task.requesterUserId === userId : headFor.has(t.assigneeUserId);
      }),
    );
  }
  return out;
}

interface ListRow {
  ticketId: string;
  taskId: string;
  title: string;
  priority: string;
  dueAt: Date | null;
  project: { id: string; code: string; name: string };
  status: TicketStatus;
  taskStatus: string;
  requester: { userId: string; name: string };
  assignee: { userId: string; name: string };
  updatedAt: Date;
}

/** BR-23, BR-24: the caller's Todo or Follow up rows, newest change first. */
async function myList(claims: OrgClaims, which: 'TODO' | 'FOLLOW_UP'): Promise<ListRow[]> {
  const me = claims.sub;
  const org = claims.orgId;
  const { rows, labels } = await withOrg(me, org, async (tx) => {
    const tickets = await tx.ticket.findMany({
      where: {
        organizationId: org,
        status: { not: 'CANCELLED' },
        OR: [{ assigneeUserId: me }, { task: { requesterUserId: me } }, { task: { participants: { some: { userId: me, role: 'HEAD' } } } }, { status: 'WAITING_HEAD' }],
      },
      include: { task: { include: { tickets: { select: { status: true } } } } },
      orderBy: { updatedAt: 'desc' },
    });
    const decided = await tx.taskHistory.findMany({
      where: { organizationId: org, ticketId: { in: tickets.map((t) => t.id) }, action: { in: HEAD_DECISIONS }, actorUserId: me },
      select: { ticketId: true },
    });
    const decidedByMe = new Set(decided.map((d) => d.ticketId));
    const headFor = await approvableMembers(tx, org, me, [...new Set(tickets.filter((t) => t.status === 'WAITING_HEAD').map((t) => t.assigneeUserId))]);
    const rows = tickets.filter(
      (t) =>
        listFor(
          { status: t.status as TicketStatus, requesterUserId: t.task.requesterUserId, assigneeUserId: t.assigneeUserId, decidedHeads: decidedByMe.has(t.id) ? [me] : [] },
          me,
          t.status === 'WAITING_HEAD' && headFor.has(t.assigneeUserId),
        ) === which,
    );
    return { rows, labels: await projectLabels(tx, org, [...new Set(rows.map((r) => r.task.projectId))]) };
  });
  const people = await profilesOf([...new Set(rows.flatMap((r) => [r.task.requesterUserId, r.assigneeUserId]))]);
  const person = (userId: string) => ({ userId, name: people.get(userId)?.name ?? '' });
  return rows.map((t) => ({
    ticketId: t.id,
    taskId: t.taskId,
    title: t.task.title,
    priority: t.task.priority,
    dueAt: t.task.dueAt,
    project: { id: t.task.projectId, code: labels.get(t.task.projectId)?.code ?? '', name: labels.get(t.task.projectId)?.name ?? '' },
    status: t.status as TicketStatus,
    taskStatus: taskStatus(t.task.tickets.map((x) => x.status as TicketStatus)),
    requester: person(t.task.requesterUserId),
    assignee: person(t.assigneeUserId),
    updatedAt: t.updatedAt,
  }));
}

const fieldsPayload = {
  title: Joi.string().allow('').max(10_000),
  details: Joi.string().allow('').max(20_000),
  priority: Joi.string().allow(null),
  dueAt: Joi.string().allow(null, '').max(64),
};

function stepRoute(path: string, action: TicketAction, description: string, payload?: Joi.ObjectSchema): ServerRoute {
  return {
    method: 'POST',
    path: `/tickets/{id}/${path}`,
    options: { description, validate: { params: Joi.object({ id: ID.required() }), payload: payload ?? Joi.object().allow(null) } },
    handler: async (request) => ticketStep(requireActiveMember(request), (request.params as { id: string }).id, action, (request.payload ?? {}) as StepBody),
  };
}

export const taskRoutes: ServerRoute[] = [
  {
    method: 'POST',
    path: '/tasks',
    options: {
      description: 'Open a Task with one Ticket per assignee (REQ-005 BR-1 to BR-7, AC-1 to AC-5)',
      validate: {
        payload: Joi.object({ projectId: ID.required(), assigneeUserIds: Joi.array().items(ID).max(200).required(), ...fieldsPayload }).required(),
      },
    },
    handler: async (request, h) => {
      const claims = requireActiveMember(request);
      const body = request.payload as { projectId: string; assigneeUserIds: string[] } & StepBody;
      const { fields, problems } = checkTaskFields(body, true, new Date());
      if (Object.keys(problems).length) throw fieldError(problems);
      const assigneeProblem = checkAssignees(body.assigneeUserIds, claims.sub);
      if (assigneeProblem) throw new DomainError(assigneeProblem, 400);
      const task = await withOrg(claims.sub, claims.orgId, async (tx) => {
        const project = await projectForTasks(tx, claims.orgId, body.projectId);
        if (!project.exists) throw new DomainError('PROJECT_NOT_FOUND', 404);
        if (!project.opensTasks) throw new DomainError('PROJECT_NOT_OPEN_FOR_TASKS', 409); // BR-2
        const active = await activeMemberIds(tx, claims.orgId, body.assigneeUserIds);
        if (body.assigneeUserIds.some((u) => !active.has(u))) throw new DomainError('ASSIGNEE_NOT_ACTIVE', 400);
        const data = { title: fields.title!, details: fields.details!, priority: fields.priority!, dueAt: fields.dueAt ?? null };
        const t = await tx.task.create({ data: { organizationId: claims.orgId, projectId: body.projectId, requesterUserId: claims.sub, ...data } });
        await tx.taskRevision.create({ data: { taskId: t.id, organizationId: claims.orgId, revision: 1, ...data, createdBy: claims.sub } });
        await tx.ticket.createMany({ data: body.assigneeUserIds.map((assigneeUserId) => ({ organizationId: claims.orgId, taskId: t.id, assigneeUserId })) });
        await tx.taskParticipant.createMany({
          data: [
            { taskId: t.id, organizationId: claims.orgId, userId: claims.sub, role: 'REQUESTER' as const },
            ...body.assigneeUserIds.map((userId) => ({ taskId: t.id, organizationId: claims.orgId, userId, role: 'ASSIGNEE' as const })),
          ],
        });
        await record(tx, t, null, claims.sub, 'CREATED', { assignees: body.assigneeUserIds });
        return t;
      });
      return h.response({ task: { id: task.id, revision: 1 } }).code(201);
    },
  },
  {
    method: 'GET',
    path: '/tasks/{id}',
    options: { description: 'Task, Tickets, actions and history for the people involved (REQ-005 BR-22, BR-25, BR-26)', validate: { params: Joi.object({ id: ID.required() }) } },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { id } = request.params as { id: string };
      const { task, history, project, actions } = await withOrg(claims.sub, claims.orgId, async (tx) => {
        const task = await loadTask(tx, claims.orgId, id);
        if (!(await canRead(tx, claims.orgId, claims.sub, task))) throw new DomainError('TASK_NOT_FOUND', 404);
        const project = await projectForTasks(tx, claims.orgId, task.projectId);
        const history = await tx.taskHistory.findMany({ where: { taskId: id, organizationId: claims.orgId }, orderBy: { at: 'desc' } });
        return { task, history, project, actions: await actionsFor(tx, claims.orgId, claims.sub, task, project.closed) };
      });
      const ids = new Set<string>([task.requesterUserId, ...task.tickets.map((t) => t.assigneeUserId), ...history.map((x) => x.actorUserId).filter((x): x is string => !!x)]);
      for (const x of history) {
        const d = x.details as { from?: unknown; to?: unknown; assignees?: unknown };
        if (x.action === 'REASSIGNED') [d.from, d.to].forEach((u) => typeof u === 'string' && ids.add(u));
        if (Array.isArray(d.assignees)) d.assignees.forEach((u) => typeof u === 'string' && ids.add(u));
      }
      const people = await profilesOf([...ids]);
      const person = (userId: string) => ({ userId, name: people.get(userId)?.name ?? '' });
      const isRequester = task.requesterUserId === claims.sub;
      return {
        task: {
          id: task.id,
          project: { id: task.projectId, code: project.code, name: project.name, closed: project.closed },
          requester: person(task.requesterUserId),
          revision: task.revision,
          title: task.title,
          details: task.details,
          priority: task.priority,
          dueAt: task.dueAt,
          status: taskStatus(task.tickets.map((t) => t.status as TicketStatus)),
          createdAt: task.createdAt,
          canEdit: isRequester && !project.closed && canEditTask(task.tickets.map((t) => ({ status: t.status as TicketStatus, everEstimated: t.everEstimated }))),
        },
        tickets: task.tickets.map((t) => ({
          id: t.id,
          assignee: person(t.assigneeUserId),
          status: t.status,
          estimateMinutes: t.estimateMinutes,
          estimatedRevision: t.estimatedRevision,
          newerRevision: t.estimatedRevision !== null && t.estimatedRevision < task.revision && t.status !== 'CANCELLED',
          reason: t.reason,
          actions: actions.get(t.id) ?? [],
        })),
        history: history.map((x) => ({ at: x.at, action: x.action, ticketId: x.ticketId, actor: x.actorUserId ? person(x.actorUserId) : null, details: x.details })),
        people: Object.fromEntries([...ids].map((u) => [u, people.get(u)?.name ?? ''])),
      };
    },
  },
  {
    method: 'GET',
    path: '/tasks/{id}/revisions/{n}',
    options: { description: 'An old revision of a Task (REQ-005 BR-8a, AC-21)', validate: { params: Joi.object({ id: ID.required(), n: Joi.number().integer().min(1).required() }) } },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { id, n } = request.params as { id: string; n: number };
      return withOrg(claims.sub, claims.orgId, async (tx) => {
        const task = await loadTask(tx, claims.orgId, id);
        if (!(await canRead(tx, claims.orgId, claims.sub, task))) throw new DomainError('TASK_NOT_FOUND', 404);
        const r = await tx.taskRevision.findFirst({ where: { taskId: id, organizationId: claims.orgId, revision: n } });
        if (!r) throw new DomainError('REVISION_NOT_FOUND', 404);
        return { revision: { revision: r.revision, title: r.title, details: r.details, priority: r.priority, dueAt: r.dueAt, createdAt: r.createdAt, createdBy: r.createdBy } };
      });
    },
  },
  {
    method: 'PATCH',
    path: '/tasks/{id}',
    options: {
      description: 'Edit the Task before anyone estimates; every edit is a new revision (REQ-005 BR-8, BR-8a, AC-6)',
      validate: { params: Joi.object({ id: ID.required() }), payload: Joi.object(fieldsPayload).min(1) },
    },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { id } = request.params as { id: string };
      const { fields, problems } = checkTaskFields(request.payload as StepBody, false, new Date());
      if (Object.keys(problems).length) throw fieldError(problems);
      return withOrg(claims.sub, claims.orgId, async (tx) => {
        const found = await tx.task.findFirst({ where: { id, organizationId: claims.orgId }, select: { id: true } });
        if (!found) throw new DomainError('TASK_NOT_FOUND', 404);
        await lockTask(tx, id);
        const task = await loadTask(tx, claims.orgId, id);
        if (task.requesterUserId !== claims.sub) {
          if (!(await canRead(tx, claims.orgId, claims.sub, task))) throw new DomainError('TASK_NOT_FOUND', 404);
          throw new DomainError('TASK_FORBIDDEN', 403);
        }
        if ((await projectForTasks(tx, claims.orgId, task.projectId)).closed) throw new DomainError('PROJECT_CLOSED', 409);
        if (!canEditTask(task.tickets.map((t) => ({ status: t.status as TicketStatus, everEstimated: t.everEstimated })))) throw new DomainError('TASK_NOT_EDITABLE', 409);
        const revision = await newRevision(tx, claims.orgId, id, fields, claims.sub);
        return { revision: revision ?? task.revision };
      });
    },
  },
  stepRoute('estimate', 'ESTIMATE', 'Estimate hours and minutes; counts as accepting (REQ-005 BR-9, AC-7)', Joi.object({ hours: Joi.any().required(), minutes: Joi.any().required() })),
  stepRoute('reject', 'REJECT', 'Reject with a reason (REQ-005 BR-10, AC-8)', Joi.object({ reason: Joi.string().allow('').max(5_000) })),
  stepRoute('approve-time', 'APPROVE_TIME', 'Requester approves the time; skips the head step for the direct head (REQ-005 BR-11, BR-13)'),
  stepRoute('decline-time', 'DECLINE_TIME', 'Requester declines the time: Hold (REQ-005 BR-11, AC-9)'),
  stepRoute('head-approve', 'HEAD_APPROVE', 'The head now approves: in progress (REQ-005 BR-12 to BR-16)'),
  stepRoute('head-decline', 'HEAD_DECLINE', 'The head now declines: sent back (REQ-005 BR-17, design S5)', Joi.object({ reason: Joi.string().allow('').max(5_000) }).allow(null)),
  stepRoute('resend', 'RESEND', 'Resend a rejected or sent-back Ticket, optionally editing the Task (REQ-005 BR-8, BR-18, AC-15, AC-21)', Joi.object(fieldsPayload).allow(null)),
  stepRoute('reassign', 'REASSIGN', 'Give a rejected or sent-back Ticket to another member (REQ-005 BR-18, AC-16)', Joi.object({ userId: ID.required() })),
  stepRoute('cancel', 'CANCEL', 'Requester cancels a Ticket at any step (REQ-005 BR-19, AC-17)'),
  {
    method: 'GET',
    path: '/me/todo',
    options: { description: 'Tickets waiting for the caller (REQ-005 BR-23, AC-22, AC-23)' },
    handler: async (request) => ({ items: await myList(requireActiveMember(request), 'TODO') }),
  },
  {
    method: 'GET',
    path: '/me/follow-up',
    options: { description: 'Tickets the caller is involved in, not their turn (REQ-005 BR-24, AC-22)' },
    handler: async (request) => ({ items: await myList(requireActiveMember(request), 'FOLLOW_UP') }),
  },
  {
    method: 'GET',
    path: '/tasks/open-count',
    options: { description: 'Open Tasks of a project, for the close warning (REQ-005 BR-27, AC-19)', validate: { query: Joi.object({ projectId: ID.required() }) } },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { projectId } = request.query as { projectId: string };
      return withOrg(claims.sub, claims.orgId, async (tx) => {
        const open = await tx.ticket.findMany({
          where: { organizationId: claims.orgId, status: { not: 'CANCELLED' }, task: { projectId } },
          select: { taskId: true },
          distinct: ['taskId'],
        });
        return { openTasks: open.length };
      });
    },
  },
];
