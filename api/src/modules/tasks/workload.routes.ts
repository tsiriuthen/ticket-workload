import type { ServerRoute } from '@hapi/hapi';
import Joi from 'joi';
import { requireActiveMember } from '../../shared/auth/jwt.ts';
import { withOrg, type Tx } from '../../shared/db.ts';
import { DomainError } from '../../shared/errors.ts';
import { profilesOf } from '../accounts/contracts.ts';
import { approvableMembers, memberAccess, visibleMembers, workloadPeople, type WorkloadPerson } from '../organizations/contracts.ts';
import { projectForTasks, projectLabels } from '../projects/contracts.ts';
import { taskStatus, type TicketStatus } from './domain/tasks.ts';
import { actualMinutes, COUNTED, overEstimate, workloadOf, type Workload } from './domain/workload.ts';

// REQ-007: workload, the warning when choosing people, the team dashboard, the member page and the project dashboard.
// Every figure is worked out when asked (design T2); RLS keeps every read to the chosen organisation.

const ID = Joi.string().max(64);

/** Counted estimate minutes per assignee, for the given people or for everyone (REQ-007 BR-1). */
async function countedMinutes(tx: Tx, organizationId: string, userIds?: string[], projectId?: string): Promise<Map<string, number[]>> {
  const rows = await tx.ticket.findMany({
    where: {
      organizationId,
      status: { in: [...COUNTED] },
      ...(userIds ? { assigneeUserId: { in: userIds } } : {}),
      ...(projectId ? { task: { projectId } } : {}),
    },
    select: { assigneeUserId: true, estimateMinutes: true },
  });
  const out = new Map<string, number[]>();
  for (const r of rows) out.set(r.assigneeUserId, [...(out.get(r.assigneeUserId) ?? []), r.estimateMinutes ?? 0]);
  return out;
}

async function workloads(tx: Tx, organizationId: string, people: WorkloadPerson[]): Promise<Map<string, Workload>> {
  const minutes = await countedMinutes(
    tx,
    organizationId,
    people.map((p) => p.userId),
  );
  return new Map(people.map((p) => [p.userId, workloadOf(minutes.get(p.userId) ?? [], p.hoursPerDay)]));
}

const LEVEL_ORDER = { OVER: 0, NEAR: 1, OK: 2 } as const;

/** Task ids the viewer may open (REQ-005 BR-25), for titles on the member page (design S1). */
async function readableTasks(tx: Tx, organizationId: string, viewerId: string, tickets: { taskId: string; status: string; assigneeUserId: string }[]): Promise<Set<string>> {
  const ids = [...new Set(tickets.map((t) => t.taskId))];
  if (ids.length === 0) return new Set();
  const involved = await tx.taskParticipant.findMany({ where: { organizationId, taskId: { in: ids }, userId: viewerId }, select: { taskId: true } });
  const out = new Set(involved.map((p) => p.taskId));
  const waiting = tickets.filter((t) => t.status === 'WAITING_HEAD' && !out.has(t.taskId));
  if (waiting.length) {
    const headFor = await approvableMembers(tx, organizationId, viewerId, [...new Set(waiting.map((t) => t.assigneeUserId))]);
    for (const t of waiting) if (headFor.has(t.assigneeUserId)) out.add(t.taskId);
  }
  return out;
}

export const workloadRoutes: ServerRoute[] = [
  {
    method: 'GET',
    path: '/workload/people',
    options: {
      description: 'Workload of chosen people, for the warning when choosing assignees (REQ-007 BR-7, BR-8, AC-9)',
      validate: { query: Joi.object({ ids: Joi.string().max(5_000).allow('').default('') }) },
    },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const ids = [...new Set((request.query as { ids: string }).ids.split(',').map((s) => s.trim()).filter(Boolean))].slice(0, 200);
      if (ids.length === 0) return { people: [] };
      const people = await withOrg(claims.sub, claims.orgId, async (tx) => {
        const found = await workloadPeople(tx, claims.orgId, ids); // inactive and unknown ids are left out
        const w = await workloads(tx, claims.orgId, found);
        return found.map((p) => ({ userId: p.userId, hoursPerDay: p.hoursPerDay, ...w.get(p.userId)! }));
      });
      return { people };
    },
  },
  {
    method: 'GET',
    path: '/workload/team',
    options: { description: 'Team dashboard: the people the caller may see, overloaded first (REQ-007 BR-9 to BR-11, AC-3 to AC-7)' },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const rows = await withOrg(claims.sub, claims.orgId, async (tx) => {
        const visible = await visibleMembers(tx, claims.orgId, claims.sub);
        const people = (await workloadPeople(tx, claims.orgId)).filter((p) => visible.has(p.userId));
        const w = await workloads(tx, claims.orgId, people);
        return people.map((p) => ({ person: p, workload: w.get(p.userId)! }));
      });
      const names = await profilesOf(rows.map((r) => r.person.userId));
      return {
        people: rows
          .map(({ person, workload }) => ({
            userId: person.userId,
            name: names.get(person.userId)?.name ?? '',
            team: person.teamId ? { id: person.teamId, name: person.teamName } : null,
            hoursPerDay: person.hoursPerDay,
            ...workload,
          }))
          .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.minutes - a.minutes || a.name.localeCompare(b.name)),
      };
    },
  },
  {
    method: 'GET',
    path: '/workload/members/{userId}',
    options: {
      description: 'Member page: workload, unfinished and done Tickets with estimate against actual time (REQ-007 BR-4, BR-12, AC-10, AC-13)',
      validate: { params: Joi.object({ userId: ID.required() }) },
    },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { userId } = request.params as { userId: string };
      const now = new Date();
      const data = await withOrg(claims.sub, claims.orgId, async (tx) => {
        const [person] = await workloadPeople(tx, claims.orgId, [userId]);
        const access = await memberAccess(tx, claims.orgId, userId);
        if (!person && !(await tx.membership.findFirst({ where: { organizationId: claims.orgId, userId }, select: { userId: true } }))) {
          throw new DomainError('MEMBER_NOT_FOUND', 404);
        }
        const tickets = await tx.ticket.findMany({
          where: { organizationId: claims.orgId, assigneeUserId: userId, status: { not: 'CANCELLED' } },
          include: { task: { select: { id: true, title: true, projectId: true } } },
          orderBy: { updatedAt: 'desc' },
          take: 200,
        });
        const readable = await readableTasks(tx, claims.orgId, claims.sub, tickets.map((t) => ({ taskId: t.taskId, status: t.status, assigneeUserId: t.assigneeUserId })));
        const labels = await projectLabels(tx, claims.orgId, [...new Set(tickets.map((t) => t.task.projectId))]);
        const minutes = tickets.filter((t) => COUNTED.includes(t.status as TicketStatus)).map((t) => t.estimateMinutes ?? 0);
        return { person, access, tickets, readable, labels, workload: person ? workloadOf(minutes, person.hoursPerDay) : null };
      });
      const view = (t: (typeof data.tickets)[number]) => {
        const timed = { status: t.status as TicketStatus, estimateMinutes: t.estimateMinutes, startedAt: t.startedAt, doneAt: t.doneAt };
        const open = data.readable.has(t.taskId);
        return {
          ticketId: t.id,
          task: open ? { id: t.task.id, title: t.task.title } : null, // design S1
          project: { id: t.task.projectId, code: data.labels.get(t.task.projectId)?.code ?? '' },
          status: t.status,
          estimateMinutes: t.estimateMinutes,
          startedAt: t.startedAt,
          doneAt: t.doneAt,
          actualMinutes: actualMinutes(timed),
          overEstimate: overEstimate(timed, now),
        };
      };
      return {
        member: {
          userId,
          active: data.access.active,
          team: data.person?.teamId ? { id: data.person.teamId, name: data.person.teamName } : null,
          hoursPerDay: data.person?.hoursPerDay ?? null,
        },
        workload: data.workload,
        open: data.tickets.filter((t) => t.status !== 'DONE').map(view),
        done: data.tickets.filter((t) => t.status === 'DONE').map(view),
      };
    },
  },
  {
    method: 'GET',
    path: '/workload/projects/{projectId}',
    options: {
      description: 'Project dashboard: people with unfinished Tickets and Task counts by status (REQ-007 BR-14, BR-15, AC-11)',
      validate: { params: Joi.object({ projectId: ID.required() }) },
    },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { projectId } = request.params as { projectId: string };
      const data = await withOrg(claims.sub, claims.orgId, async (tx) => {
        if (!(await projectForTasks(tx, claims.orgId, projectId)).exists) throw new DomainError('PROJECT_NOT_FOUND', 404);
        const tasks = await tx.task.findMany({ where: { organizationId: claims.orgId, projectId }, select: { markedDoneAt: true, tickets: { select: { status: true, assigneeUserId: true, estimateMinutes: true } } } });
        const live = tasks.flatMap((t) => t.tickets).filter((x) => x.status !== 'CANCELLED' && x.status !== 'DONE');
        const ids = [...new Set(live.map((x) => x.assigneeUserId))];
        const people = await workloadPeople(tx, claims.orgId, ids);
        return { tasks, live, people, overall: await workloads(tx, claims.orgId, people) };
      });
      const names = await profilesOf(data.people.map((p) => p.userId));
      const counts: Record<string, number> = {};
      for (const t of data.tasks) {
        const s = taskStatus(t.tickets.map((x) => x.status as TicketStatus), t.markedDoneAt !== null);
        counts[s] = (counts[s] ?? 0) + 1;
      }
      return {
        people: data.people
          .map((p) => ({
            userId: p.userId,
            name: names.get(p.userId)?.name ?? '',
            // BR-15: hours of counted Tickets in this project, and overall days of work
            projectMinutes: data.live.filter((x) => x.assigneeUserId === p.userId && COUNTED.includes(x.status as TicketStatus)).reduce((a, x) => a + (x.estimateMinutes ?? 0), 0),
            projectTickets: data.live.filter((x) => x.assigneeUserId === p.userId).length,
            ...data.overall.get(p.userId)!,
          }))
          .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || a.name.localeCompare(b.name)),
        taskCounts: counts,
      };
    },
  },
];
