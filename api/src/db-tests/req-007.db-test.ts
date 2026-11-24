// REQ-007 integration tests (shares the REQ-005 fixture) against a migrated and seeded database (npm run test:db).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Server } from '@hapi/hapi';
import { createServer } from '../server.ts';
import { prisma, withOrg } from '../shared/db.ts';
import type { EventBus } from '../shared/events/event-bus.ts';

let server: Server;
let events: EventBus;
const run = randomUUID().slice(0, 8);
const PASSWORD = 'Abcd123!';
const quiet = { info: () => {}, warn: () => {}, error: () => {} };

before(async () => {
  ({ server, events } = await createServer({ port: 0, jwtSecret: 'db-test-secret-0123456789abcdef-0123', jwtTtlSeconds: 600, outboxPollMs: 1000, logLevel: 'silent' }));
});
after(async () => {
  await prisma.$disconnect();
});

async function call(method: string, url: string, payload?: object, token?: string) {
  const res = await server.inject({ method, url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.result as Record<string, any> };
}

async function signUp(label: string) {
  const email = `${label}-${run}@example.com`;
  const res = await call('POST', '/accounts', { name: label, email, password: PASSWORD, phoneCountry: 'TH', phoneNumber: '0812345678', acceptedPolicy: true });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { email, token: res.body.token as string, id: res.body.user.id as string };
}

async function choose(token: string, orgId: string) {
  const res = await call('POST', '/session/organization', { organizationId: orgId }, token);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.token as string;
}

type Member = Awaited<ReturnType<typeof signUp>> & { orgToken: string };

/**
 * An organisation with an active project and two top-level teams:
 * team A headed by `ha` with member `a1`, team B headed by `hb` with members `b1`, `b2`.
 */
async function org(label: string) {
  const admin = await signUp(label);
  const res = await call('POST', '/organizations', { name: `${label} Co ${run}`, code: 'ABC', packageCode: 'sample-small' }, admin.token);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const orgId = res.body.organization.id as string;
  const orgToken = res.body.token as string;

  async function add(who: string, roles: { admin?: boolean; executive?: boolean } = {}): Promise<Member> {
    const user = await signUp(`${label}-${who}`);
    const inv = await call('POST', '/invitations', { email: user.email, ...roles }, orgToken);
    assert.equal(inv.status, 201, JSON.stringify(inv.body));
    assert.equal((await call('POST', `/me/invitations/${inv.body.invitation.id}/accept`, undefined, user.token)).status, 200);
    return { ...user, orgToken: await choose(user.token, orgId) };
  }
  async function team(name: string, headUserId: string, parentId: string | null = null): Promise<string> {
    const r = await call('POST', '/teams', { name, parentId, headUserId }, orgToken);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return r.body.team.id as string;
  }
  async function place(userId: string, teamId: string | null) {
    const r = await call('PUT', `/members/${userId}/team`, { teamId }, orgToken);
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  async function project(status: 'IN_DEVELOPMENT' | 'ACTIVE' | 'ON_HOLD' | 'CLOSED' = 'ACTIVE') {
    const r = await call('POST', '/projects', { name: `P ${randomUUID().slice(0, 6)}`, startDate: '2026-01-01', ownerUserId: admin.id }, orgToken);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const id = r.body.project.id as string;
    const action = { ACTIVE: 'PUBLISH', ON_HOLD: 'HOLD', CLOSED: 'CLOSE', IN_DEVELOPMENT: null }[status];
    if (action) assert.equal((await call('POST', `/projects/${id}/status`, { action }, orgToken)).status, 200);
    return id;
  }

  const ha = await add('ha');
  const hb = await add('hb');
  const a1 = await add('a1');
  const b1 = await add('b1');
  const b2 = await add('b2');
  const teamA = await team('A', ha.id);
  const teamB = await team('B', hb.id);
  await place(a1.id, teamA);
  await place(b1.id, teamB);
  await place(b2.id, teamB);
  const projectId = await project();
  return { admin, orgId, orgToken, add, team, place, project, projectId, ha, hb, a1, b1, b2, teamA, teamB };
}

type Org = Awaited<ReturnType<typeof org>>;

async function openTask(o: Org, token: string, assigneeUserIds: string[], extra: Record<string, unknown> = {}) {
  const r = await call('POST', '/tasks', { projectId: o.projectId, title: 'Fix the report', details: 'Numbers are off', assigneeUserIds, ...extra }, token);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.task.id as string;
}

async function details(taskId: string, token: string) {
  const r = await call('GET', `/tasks/${taskId}`, undefined, token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body as { task: any; tickets: any[]; history: any[] };
}

const ticketOf = async (taskId: string, token: string, assigneeId: string) => (await details(taskId, token)).tickets.find((t) => t.assignee.userId === assigneeId);

async function step(ticketId: string, path: string, token: string, payload?: object, expect = 200) {
  const r = await call('POST', `/tickets/${ticketId}/${path}`, payload, token);
  assert.equal(r.status, expect, `${path}: ${JSON.stringify(r.body)}`);
  return r.body;
}

/** Take a Ticket to waiting for head approval: estimate, then the Requester approves the time. */
async function toHead(ticketId: string, assignee: Member, requester: Member | { orgToken: string }) {
  await step(ticketId, 'estimate', assignee.orgToken, { hours: 4, minutes: 0 });
  await step(ticketId, 'approve-time', requester.orgToken);
}

const inList = async (which: 'todo' | 'follow-up', token: string, ticketId: string) =>
  ((await call('GET', `/me/${which}`, undefined, token)).body.items as any[]).some((x) => x.ticketId === ticketId);

const hour = 60;

/** A Ticket for `assignee` estimated at `hours`, taken to `to` through the API (Requester a1, head hb for team B). */
async function ticketAt(o: Org, assignee: Member, hours: number, to: 'WAITING_START' | 'IN_PROGRESS' | 'SUBMITTED' | 'RECHECK' | 'DONE', head = o.hb) {
  const id = await openTask(o, o.a1.orgToken, [assignee.id]);
  const t = (await ticketOf(id, o.a1.orgToken, assignee.id)).id as string;
  await step(t, 'estimate', assignee.orgToken, { hours, minutes: 0 });
  await step(t, 'approve-time', o.a1.orgToken);
  await step(t, 'head-approve', head.orgToken);
  if (to === 'WAITING_START') return { id, t };
  await step(t, 'start', assignee.orgToken);
  if (to === 'IN_PROGRESS') return { id, t };
  await step(t, 'submit', assignee.orgToken, { solution: 'Done' });
  if (to === 'SUBMITTED') return { id, t };
  if (to === 'RECHECK') {
    await step(t, 'return', o.a1.orgToken, { note: 'Again' });
    return { id, t };
  }
  await step(t, 'accept', o.a1.orgToken);
  return { id, t };
}

async function people(token: string, ids: string[]) {
  const r = await call('GET', `/workload/people?ids=${ids.join(',')}`, undefined, token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return new Map((r.body.people as any[]).map((p) => [p.userId, p]));
}

async function team(token: string) {
  const r = await call('GET', '/workload/team', undefined, token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.people as any[];
}

async function setHours(o: Org, userId: string, hoursPerDay: number) {
  assert.equal((await call('PUT', `/members/${userId}/hours`, { hoursPerDay }, o.orgToken)).status, 200);
}

/** Move a Ticket's times into the past, as if work started earlier (tests only). */
async function backdate(o: Org, ticketId: string, startedHoursAgo: number, doneHoursAgo?: number) {
  const now = Date.now();
  await withOrg(o.admin.id, o.orgId, (tx) =>
    tx.ticket.update({
      where: { id: ticketId },
      data: { startedAt: new Date(now - startedHoursAgo * 3_600_000), ...(doneHoursAgo !== undefined ? { doneAt: new Date(now - doneHoursAgo * 3_600_000) } : {}) },
    }),
  );
}

test('[REQ-007][AC-1] in progress and Recheck count; waiting to start does not', async () => {
  const o = await org('l1');
  await ticketAt(o, o.b1, 16, 'IN_PROGRESS');
  await ticketAt(o, o.b1, 8, 'RECHECK');
  await ticketAt(o, o.b1, 4, 'WAITING_START');
  const p = (await people(o.a1.orgToken, [o.b1.id])).get(o.b1.id);
  assert.deepEqual({ minutes: p.minutes, days: p.days, level: p.level }, { minutes: 24 * hour, days: 3, level: 'OVER' });
});

test('[REQ-007][AC-2] submitted counts; done does not', async () => {
  const o = await org('l2');
  await setHours(o, o.b2.id, 4);
  await ticketAt(o, o.b2, 6, 'SUBMITTED');
  await ticketAt(o, o.b2, 10, 'DONE');
  assert.equal((await people(o.a1.orgToken, [o.b2.id])).get(o.b2.id).days, 1.5);
});

test('[REQ-007][AC-3] a head sees their team and every team under it, nobody else', async () => {
  const o = await org('l3');
  const n1 = await o.add('n1');
  const nh = await o.add('nh');
  const north = await o.team('B North', nh.id, o.teamB);
  await o.place(n1.id, north);
  const seen = new Set((await team(o.hb.orgToken)).map((p) => p.userId));
  for (const u of [o.hb.id, o.b1.id, o.b2.id, nh.id, n1.id]) assert.ok(seen.has(u), u);
  for (const u of [o.ha.id, o.a1.id]) assert.ok(!seen.has(u), u);
  const fromSub = new Set((await team(nh.orgToken)).map((p) => p.userId));
  assert.deepEqual([...fromSub].sort(), [n1.id, nh.id].sort());
});

test('[REQ-007][AC-4] executives and admins see everyone; an employee sees themself', async () => {
  const o = await org('l4');
  const exec = await o.add('exec', { executive: true });
  const all = new Set([o.admin.id, exec.id, o.ha.id, o.hb.id, o.a1.id, o.b1.id, o.b2.id]);
  for (const token of [o.orgToken, exec.orgToken]) assert.deepEqual(new Set((await team(token)).map((p) => p.userId)), all);
  assert.deepEqual((await team(o.b1.orgToken)).map((p) => p.userId), [o.b1.id]);
});

test('[REQ-007][AC-5] inactive members are not on the dashboard or counted', async () => {
  const o = await org('l5');
  const gone = await o.add('gone');
  assert.equal((await call('POST', `/members/${gone.id}/inactivate`, undefined, o.orgToken)).status, 200);
  assert.ok(!(await team(o.orgToken)).some((p) => p.userId === gone.id));
  assert.equal((await people(o.orgToken, [gone.id])).size, 0);
});

test('[REQ-007] BR-10 the dashboard shows name, team, days, hours per day and level, overloaded first', async () => {
  const o = await org('l6');
  await ticketAt(o, o.b1, 10, 'IN_PROGRESS');
  const rows = await team(o.hb.orgToken);
  assert.equal(rows[0].userId, o.b1.id);
  assert.equal(rows[0].level, 'OVER');
  assert.equal(rows[0].team.name, 'B');
  assert.equal(rows[0].hoursPerDay, 8);
  assert.equal(rows.find((p) => p.userId === o.b2.id).level, 'OK');
});

test('[REQ-007][AC-6] an admin reads the member page and changes hours per day', async () => {
  const o = await org('l6b');
  const r = await call('GET', `/workload/members/${o.b1.id}`, undefined, o.orgToken);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await setHours(o, o.b1.id, 6);
  assert.equal((await call('GET', `/workload/members/${o.b1.id}`, undefined, o.orgToken)).body.member.hoursPerDay, 6);
});

test('[REQ-007][AC-7] another organisation is not on the dashboard and cannot read a member page', async () => {
  const a = await org('l7a');
  const b = await org('l7b');
  const seen = new Set((await team(b.orgToken)).map((p) => p.userId));
  for (const u of [a.admin.id, a.b1.id]) assert.ok(!seen.has(u));
  assert.equal((await call('GET', `/workload/members/${a.b1.id}`, undefined, b.orgToken)).status, 404);
  assert.equal((await people(b.orgToken, [a.b1.id])).size, 0);
});

test('[REQ-007][AC-8] room, nearly overloaded and overloaded', async () => {
  const o = await org('l8');
  const level = async () => (await people(o.a1.orgToken, [o.b1.id])).get(o.b1.id).level;
  await ticketAt(o, o.b1, 6, 'IN_PROGRESS');
  assert.equal(await level(), 'OK');
  await ticketAt(o, o.b1, 1, 'IN_PROGRESS');
  assert.equal(await level(), 'NEAR');
  await ticketAt(o, o.b1, 2, 'IN_PROGRESS');
  assert.equal(await level(), 'OVER');
});

test('[REQ-007][AC-9] the warning lists every chosen person who is overloaded or nearly overloaded', async () => {
  const o = await org('l9');
  await ticketAt(o, o.b1, 9, 'IN_PROGRESS');
  await ticketAt(o, o.b2, 7, 'IN_PROGRESS');
  const p = await people(o.a1.orgToken, [o.b1.id, o.b2.id, o.ha.id]);
  assert.equal(p.get(o.b1.id).level, 'OVER');
  assert.equal(p.get(o.b2.id).level, 'NEAR');
  assert.equal(p.get(o.ha.id).level, 'OK');
  await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id]); // not blocked
});

test('[REQ-007][AC-10] an employee opens a colleague page; titles only for Tasks they may open (S1)', async () => {
  const o = await org('l10');
  const { id } = await ticketAt(o, o.b1, 3, 'IN_PROGRESS');
  const mine = await call('GET', `/workload/members/${o.b1.id}`, undefined, o.a1.orgToken); // a1 is the Requester
  assert.equal(mine.body.open[0].task.id, id);
  const other = await call('GET', `/workload/members/${o.b1.id}`, undefined, o.b2.orgToken);
  assert.equal(other.status, 200);
  assert.equal(other.body.workload.minutes, 3 * hour);
  assert.equal(other.body.open[0].task, null);
  assert.ok(other.body.open[0].project.code);
});

test('[REQ-007][AC-11] the project dashboard lists people with unfinished Tickets and Task counts', async () => {
  const o = await org('l11');
  await ticketAt(o, o.b1, 5, 'IN_PROGRESS');
  await ticketAt(o, o.b2, 2, 'WAITING_START');
  await ticketAt(o, o.b2, 1, 'DONE');
  const r = await call('GET', `/workload/projects/${o.projectId}`, undefined, o.a1.orgToken);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const byId = new Map((r.body.people as any[]).map((p) => [p.userId, p]));
  assert.equal(byId.get(o.b1.id).projectMinutes, 5 * hour);
  assert.equal(byId.get(o.b2.id).projectMinutes, 0); // waiting to start does not count
  assert.equal(byId.get(o.b2.id).projectTickets, 1);
  assert.deepEqual(r.body.taskCounts, { IN_PROGRESS: 2, ALL_DONE: 1 });
});

test('[REQ-007][AC-12] a Ticket started longer ago than its estimate is over its estimate', async () => {
  const o = await org('l12');
  const late = await ticketAt(o, o.b1, 2, 'IN_PROGRESS');
  const fresh = await ticketAt(o, o.b2, 4, 'IN_PROGRESS');
  await backdate(o, late.t, 3);
  await backdate(o, fresh.t, 1);
  assert.equal((await ticketOf(late.id, o.a1.orgToken, o.b1.id)).overEstimate, true);
  assert.equal((await ticketOf(fresh.id, o.a1.orgToken, o.b2.id)).overEstimate, false);
});

test('[REQ-007][AC-13] the member page shows done Tickets with estimate against actual time', async () => {
  const o = await org('l13');
  await ticketAt(o, o.b1, 2, 'IN_PROGRESS');
  const done = await ticketAt(o, o.b1, 4, 'DONE');
  await backdate(o, done.t, 7, 1); // 6 hours from start to done
  const r = (await call('GET', `/workload/members/${o.b1.id}`, undefined, o.a1.orgToken)).body;
  assert.equal(r.open.length, 1);
  assert.equal(r.done.length, 1);
  assert.equal(r.done[0].estimateMinutes, 4 * hour);
  assert.equal(r.done[0].actualMinutes, 6 * hour);
  assert.equal(r.done[0].overEstimate, true);
  assert.equal(r.member.team.name, 'B');
  assert.equal(r.member.hoursPerDay, 8);
});
