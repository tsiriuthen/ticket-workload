// REQ-005 integration tests against a migrated and seeded database (npm run test:db).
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

test('[REQ-005][AC-1] an employee opens a Task for two assignees: priority normal, two Tickets waiting for estimate', async () => {
  const o = await org('t1');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id]);
  const d = await details(id, o.a1.orgToken);
  assert.equal(d.task.priority, 'NORMAL');
  assert.equal(d.task.dueAt, null);
  assert.equal(d.task.requester.userId, o.a1.id);
  assert.equal(d.task.revision, 1);
  assert.deepEqual(d.tickets.map((t) => t.status), ['WAITING_ESTIMATE', 'WAITING_ESTIMATE']);
  assert.deepEqual(new Set(d.tickets.map((t) => t.assignee.userId)), new Set([o.b1.id, o.b2.id]));
});

test('[REQ-005][AC-2] title and details are required', async () => {
  const o = await org('t2');
  const r = await call('POST', '/tasks', { projectId: o.projectId, title: ' ', details: '', assigneeUserIds: [o.b1.id] }, o.a1.orgToken);
  assert.equal(r.status, 400);
  assert.deepEqual(r.body.details.fields, { title: 'REQUIRED', details: 'REQUIRED' });
});

test('[REQ-005][AC-3] the due date must be in the future', async () => {
  const o = await org('t3');
  const past = new Date(Date.now() - 60 * 60_000).toISOString();
  const later = new Date(Date.now() + 5 * 60 * 60_000).toISOString();
  const r = await call('POST', '/tasks', { projectId: o.projectId, title: 't', details: 'd', dueAt: past, assigneeUserIds: [o.b1.id] }, o.a1.orgToken);
  assert.equal(r.status, 400);
  assert.equal(r.body.details.fields.dueAt, 'IN_PAST');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id], { dueAt: later, priority: 'URGENT' });
  const d = await details(id, o.a1.orgToken);
  assert.equal(new Date(d.task.dueAt).toISOString(), later);
  assert.equal(d.task.priority, 'URGENT');
});

test('[REQ-005][AC-4] a project on hold or closed refuses new Tasks', async () => {
  const o = await org('t4');
  for (const status of ['ON_HOLD', 'CLOSED'] as const) {
    const projectId = await o.project(status);
    const r = await call('POST', '/tasks', { projectId, title: 't', details: 'd', assigneeUserIds: [o.b1.id] }, o.a1.orgToken);
    assert.equal(r.status, 409, status);
    assert.equal(r.body.code, 'PROJECT_NOT_OPEN_FOR_TASKS');
  }
  const dev = await o.project('IN_DEVELOPMENT');
  assert.equal((await call('POST', '/tasks', { projectId: dev, title: 't', details: 'd', assigneeUserIds: [o.b1.id] }, o.a1.orgToken)).status, 201);
});

test('[REQ-005][AC-5] the Requester or an inactive member cannot be an assignee', async () => {
  const o = await org('t5');
  const self = await call('POST', '/tasks', { projectId: o.projectId, title: 't', details: 'd', assigneeUserIds: [o.a1.id] }, o.a1.orgToken);
  assert.equal(self.body.code, 'ASSIGNEE_IS_REQUESTER');
  const gone = await o.add('gone');
  assert.equal((await call('POST', `/members/${gone.id}/inactivate`, undefined, o.orgToken)).status, 200);
  const inactive = await call('POST', '/tasks', { projectId: o.projectId, title: 't', details: 'd', assigneeUserIds: [gone.id] }, o.a1.orgToken);
  assert.equal(inactive.body.code, 'ASSIGNEE_NOT_ACTIVE');
});

test('[REQ-005][AC-6] the Requester edits before anyone estimates, not after; the history records it', async () => {
  const o = await org('t6');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id]);
  const ok = await call('PATCH', `/tasks/${id}`, { title: 'Fix the monthly report' }, o.a1.orgToken);
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.revision, 2);
  let d = await details(id, o.a1.orgToken);
  assert.equal(d.task.title, 'Fix the monthly report');
  assert.ok(d.history.some((h) => h.action === 'EDITED' && h.actor.userId === o.a1.id));
  await step(d.tickets.find((t) => t.assignee.userId === o.b1.id).id, 'estimate', o.b1.orgToken, { hours: 2, minutes: 0 });
  const late = await call('PATCH', `/tasks/${id}`, { title: 'Again' }, o.a1.orgToken);
  assert.equal(late.status, 409);
  assert.equal(late.body.code, 'TASK_NOT_EDITABLE');
  d = await details(id, o.a1.orgToken);
  assert.equal(d.task.canEdit, false);
  // only the Requester edits
  assert.equal((await call('PATCH', `/tasks/${id}`, { title: 'x' }, o.b1.orgToken)).status, 403);
});

test('[REQ-005][AC-7] an estimate accepts the work; invalid estimates are refused', async () => {
  const o = await org('t7');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  for (const bad of [{ hours: 1.5, minutes: 0 }, { hours: 0, minutes: 70 }, { hours: 0, minutes: 0 }]) {
    const r = await step(t.id, 'estimate', o.b1.orgToken, bad, 400);
    assert.equal(r.code, 'ESTIMATE_INVALID');
  }
  await step(t.id, 'estimate', o.b1.orgToken, { hours: 12, minutes: 30 });
  const after = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal(after.status, 'WAITING_REQUESTER');
  assert.equal(after.estimateMinutes, 750);
  // the Requester cannot estimate for the assignee
  assert.equal((await call('POST', `/tickets/${t.id}/estimate`, { hours: 1, minutes: 0 }, o.a1.orgToken)).status, 403);
});

test('[REQ-005][AC-8] rejecting needs a reason; the Requester sees it', async () => {
  const o = await org('t8');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal((await step(t.id, 'reject', o.b1.orgToken, { reason: '  ' }, 400)).code, 'REJECT_REASON_REQUIRED');
  await step(t.id, 'reject', o.b1.orgToken, { reason: 'Busy with the audit' });
  const seen = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal(seen.status, 'REJECTED');
  assert.equal(seen.reason, 'Busy with the audit');
});

test('[REQ-005][AC-9] declined time goes on Hold; a new estimate waits for the Requester again', async () => {
  const o = await org('t9');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await step(t.id, 'estimate', o.b1.orgToken, { hours: 20, minutes: 0 });
  await step(t.id, 'decline-time', o.a1.orgToken);
  assert.equal((await ticketOf(id, o.a1.orgToken, o.b1.id)).status, 'HOLD');
  await step(t.id, 'reject', o.b1.orgToken, { reason: 'no' }, 409); // design S4
  await step(t.id, 'estimate', o.b1.orgToken, { hours: 8, minutes: 0 });
  const back = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal(back.status, 'WAITING_REQUESTER');
  assert.equal(back.estimateMinutes, 480);
});

test('[REQ-005][AC-10] only the head of the assignee\'s team approves', async () => {
  const o = await org('t10');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toHead(t.id, o.b1, o.a1);
  assert.equal((await ticketOf(id, o.a1.orgToken, o.b1.id)).status, 'WAITING_HEAD');
  // head of team A is not involved: the Ticket is not even visible
  assert.equal((await call('POST', `/tickets/${t.id}/head-approve`, undefined, o.ha.orgToken)).status, 404);
  await step(t.id, 'head-approve', o.hb.orgToken);
  assert.equal((await ticketOf(id, o.a1.orgToken, o.b1.id)).status, 'WAITING_START');
});

test('[REQ-005][AC-11] a direct head as Requester skips the head step', async () => {
  const o = await org('t11');
  const id = await openTask(o, o.hb.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.hb.orgToken, o.b1.id);
  await toHead(t.id, o.b1, o.hb);
  const d = await details(id, o.hb.orgToken);
  assert.equal(d.tickets[0].status, 'WAITING_START');
  assert.ok(d.history.some((h) => h.action === 'HEAD_SKIPPED'));
});

test('[REQ-005][AC-12] a head further up does not skip the direct head', async () => {
  const o = await org('t12');
  const somchai = await o.add('somchai');
  const somying = await o.add('somying');
  const n1 = await o.add('n1');
  const sales = await o.team('Sales', somchai.id);
  const north = await o.team('Sales North', somying.id, sales);
  await o.place(n1.id, north);
  const id = await openTask(o, somchai.orgToken, [n1.id]);
  const t = await ticketOf(id, somchai.orgToken, n1.id);
  await toHead(t.id, n1, somchai);
  assert.equal((await ticketOf(id, somchai.orgToken, n1.id)).status, 'WAITING_HEAD');
  assert.equal((await call('POST', `/tickets/${t.id}/head-approve`, undefined, somchai.orgToken)).status, 403);
  await step(t.id, 'head-approve', somying.orgToken);
});

test('[REQ-005][AC-13] the first executive decides; the second cannot decide again, also when both press at once', async () => {
  const o = await org('t13');
  const e1 = await o.add('e1', { executive: true });
  const e2 = await o.add('e2', { executive: true });
  // hb heads the top-level team B, so every active executive is hb's head
  const one = await openTask(o, o.a1.orgToken, [o.hb.id]);
  const t1 = await ticketOf(one, o.a1.orgToken, o.hb.id);
  await toHead(t1.id, o.hb, o.a1);
  await step(t1.id, 'head-approve', e1.orgToken);
  assert.equal((await ticketOf(one, o.a1.orgToken, o.hb.id)).status, 'WAITING_START');
  assert.equal((await call('POST', `/tickets/${t1.id}/head-decline`, undefined, e2.orgToken)).status, 409);

  const two = await openTask(o, o.a1.orgToken, [o.hb.id]);
  const t2 = await ticketOf(two, o.a1.orgToken, o.hb.id);
  await toHead(t2.id, o.hb, o.a1);
  const results = await Promise.all([
    call('POST', `/tickets/${t2.id}/head-approve`, undefined, e1.orgToken),
    call('POST', `/tickets/${t2.id}/head-decline`, undefined, e2.orgToken),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const decided = (await details(two, o.a1.orgToken)).history.filter((h) => h.action === 'HEAD_APPROVED' || h.action === 'HEAD_DECLINED');
  assert.equal(decided.length, 1);
});

test('[REQ-005] design S2: an executive who heads a top-level team does not approve their own Ticket', async () => {
  const o = await org('ts2');
  const boss = await o.add('boss', { executive: true });
  const other = await o.add('other', { executive: true });
  await o.team('Board', boss.id);
  const id = await openTask(o, o.a1.orgToken, [boss.id]);
  const t = await ticketOf(id, o.a1.orgToken, boss.id);
  await toHead(t.id, boss, o.a1);
  assert.equal((await call('POST', `/tickets/${t.id}/head-approve`, undefined, boss.orgToken)).status, 403);
  await step(t.id, 'head-approve', other.orgToken);
});

test('[REQ-005][AC-14] after a move the new head approves', async () => {
  const o = await org('t14');
  const hc = await o.add('hc');
  const teamC = await o.team('C', hc.id);
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toHead(t.id, o.b1, o.a1);
  await o.place(o.b1.id, teamC);
  assert.equal((await call('POST', `/tickets/${t.id}/head-approve`, undefined, o.hb.orgToken)).status, 404);
  await step(t.id, 'head-approve', hc.orgToken);
});

test('[REQ-005][AC-15] a sent-back Ticket is resent and needs a new estimate', async () => {
  const o = await org('t15');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toHead(t.id, o.b1, o.a1);
  await step(t.id, 'head-decline', o.hb.orgToken, { reason: 'Team is full this week' });
  let seen = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal(seen.status, 'SENT_BACK');
  assert.equal(seen.reason, 'Team is full this week');
  await step(t.id, 'resend', o.a1.orgToken, { details: 'Only the summary sheet' });
  seen = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal(seen.status, 'WAITING_ESTIMATE');
  assert.equal(seen.estimateMinutes, null);
  await step(t.id, 'approve-time', o.a1.orgToken, undefined, 409); // must be estimated again
});

test('[REQ-005][AC-16] a rejected Ticket goes to a new assignee', async () => {
  const o = await org('t16');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await step(t.id, 'reject', o.b1.orgToken, { reason: 'Not my area' });
  assert.equal((await step(t.id, 'reassign', o.a1.orgToken, { userId: o.a1.id }, 400)).code, 'ASSIGNEE_IS_REQUESTER');
  await step(t.id, 'reassign', o.a1.orgToken, { userId: o.b2.id });
  const d = await details(id, o.a1.orgToken);
  assert.equal(d.tickets[0].assignee.userId, o.b2.id);
  assert.equal(d.tickets[0].status, 'WAITING_ESTIMATE');
});

test('[REQ-005][AC-17] the Requester cancels at any step; the history records it', async () => {
  const o = await org('t17');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id]);
  const t1 = await ticketOf(id, o.a1.orgToken, o.b1.id);
  const t2 = await ticketOf(id, o.a1.orgToken, o.b2.id);
  await toHead(t2.id, o.b2, o.a1);
  await step(t2.id, 'head-approve', o.hb.orgToken);
  assert.equal((await call('POST', `/tickets/${t1.id}/cancel`, undefined, o.b1.orgToken)).status, 403); // only the Requester
  await step(t1.id, 'cancel', o.a1.orgToken);
  await step(t2.id, 'cancel', o.a1.orgToken); // in progress
  const d = await details(id, o.a1.orgToken);
  assert.deepEqual(d.tickets.map((t) => t.status), ['CANCELLED', 'CANCELLED']);
  assert.equal(d.history.filter((h) => h.action === 'CANCELLED').length, 2);
  const outbox = await withOrg(o.admin.id, o.orgId, (tx) => tx.outboxEvent.count({ where: { type: 'task.ticket-cancelled.v1', aggregateId: id } }));
  assert.equal(outbox, 2);
});

test('[REQ-005][AC-18] the Task status follows its three Tickets', async () => {
  const o = await org('t18');
  const b3 = await o.add('b3');
  await o.place(b3.id, o.teamB);
  const id = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id, b3.id]);
  const d0 = await details(id, o.a1.orgToken);
  const [t1, t2, t3] = [o.b1, o.b2, b3].map((m) => d0.tickets.find((t) => t.assignee.userId === m.id));
  const status = async () => (await details(id, o.a1.orgToken)).task.status;
  await toHead(t1.id, o.b1, o.a1);
  assert.equal(await status(), 'PENDING'); // one waits for the head, two for estimate
  await toHead(t2.id, o.b2, o.a1);
  await toHead(t3.id, b3, o.a1);
  assert.equal(await status(), 'WAITING_APPROVAL');
  await step(t3.id, 'cancel', o.a1.orgToken);
  assert.equal(await status(), 'WAITING_APPROVAL'); // two wait, one cancelled
  await step(t1.id, 'head-approve', o.hb.orgToken);
  assert.equal(await status(), 'IN_PROGRESS');
  await step(t1.id, 'cancel', o.a1.orgToken);
  await step(t2.id, 'cancel', o.a1.orgToken);
  assert.equal(await status(), 'CANCELLED');
});

test('[REQ-005][AC-19] closing a project warns with the open count, then cancels open Tickets with a history entry', async () => {
  const o = await org('t19');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id]);
  const t1 = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toHead(t1.id, o.b1, o.a1);
  assert.equal((await call('GET', `/tasks/open-count?projectId=${o.projectId}`, undefined, o.orgToken)).body.openTasks, 1);
  assert.equal((await call('POST', `/projects/${o.projectId}/status`, { action: 'CLOSE' }, o.orgToken)).status, 200);
  // until the event lands, nothing moves on except cancelling (design T2)
  assert.equal((await call('POST', `/tickets/${t1.id}/head-approve`, undefined, o.hb.orgToken)).body.code, 'PROJECT_CLOSED');
  while ((await events.dispatchOnce(quiet)) > 0);
  const d = await details(id, o.a1.orgToken);
  assert.deepEqual(d.tickets.map((t) => t.status), ['CANCELLED', 'CANCELLED']);
  assert.equal(d.history.filter((h) => h.action === 'CANCELLED_BY_PROJECT_CLOSE').length, 1);
  assert.equal(d.task.status, 'CANCELLED');
  assert.equal((await call('GET', `/tasks/open-count?projectId=${o.projectId}`, undefined, o.orgToken)).body.openTasks, 0);
});

test('[REQ-005][AC-20] another organisation cannot read or change Tasks, also in the database', async () => {
  const a = await org('t20a');
  const b = await org('t20b');
  const id = await openTask(a, a.a1.orgToken, [a.b1.id]);
  const t = await ticketOf(id, a.a1.orgToken, a.b1.id);
  assert.equal((await call('GET', `/tasks/${id}`, undefined, b.orgToken)).status, 404);
  assert.equal((await call('POST', `/tickets/${t.id}/cancel`, undefined, b.orgToken)).status, 404);
  const seen = await withOrg(b.admin.id, b.orgId, async (tx) => ({
    tasks: await tx.task.count({ where: { organizationId: a.orgId } }),
    tickets: await tx.ticket.count({ where: { organizationId: a.orgId } }),
    revisions: await tx.taskRevision.count({ where: { organizationId: a.orgId } }),
    participants: await tx.taskParticipant.count({ where: { organizationId: a.orgId } }),
    history: await tx.taskHistory.count({ where: { organizationId: a.orgId } }),
  }));
  assert.deepEqual(seen, { tasks: 0, tickets: 0, revisions: 0, participants: 0, history: 0 });
  await assert.rejects(withOrg(b.admin.id, b.orgId, (tx) => tx.ticket.create({ data: { organizationId: a.orgId, taskId: id, assigneeUserId: b.admin.id } })));
});

test('[REQ-005][AC-21] resending with an edit makes a new revision and leaves other Tickets alone', async () => {
  const o = await org('t21');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id]);
  const kob = await ticketOf(id, o.a1.orgToken, o.b1.id);
  const khai = await ticketOf(id, o.a1.orgToken, o.b2.id);
  await toHead(kob.id, o.b1, o.a1);
  await step(kob.id, 'head-approve', o.hb.orgToken);
  await step(kob.id, 'start', o.b1.orgToken); // REQ-005 v5 BR-16
  await step(khai.id, 'reject', o.b2.orgToken, { reason: 'Unclear' });
  await step(khai.id, 'resend', o.a1.orgToken, { details: 'Clearer details' });
  const d = await details(id, o.b1.orgToken);
  assert.equal(d.task.revision, 2);
  assert.equal(d.task.details, 'Clearer details');
  const byId = new Map(d.tickets.map((t) => [t.id, t]));
  assert.equal(byId.get(kob.id).status, 'IN_PROGRESS');
  assert.equal(byId.get(kob.id).newerRevision, true);
  assert.equal(byId.get(khai.id).status, 'WAITING_ESTIMATE');
  const old = await call('GET', `/tasks/${id}/revisions/1`, undefined, o.b1.orgToken);
  assert.equal(old.status, 200);
  assert.equal(old.body.revision.details, 'Numbers are off');
});

test('[REQ-005][AC-22] a Ticket moves between Todo and Follow up as it goes', async () => {
  const o = await org('t22');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = (await ticketOf(id, o.a1.orgToken, o.b1.id)).id;
  const where = async () => ({
    todo: { r: await inList('todo', o.a1.orgToken, t), kob: await inList('todo', o.b1.orgToken, t), head: await inList('todo', o.hb.orgToken, t) },
    follow: { r: await inList('follow-up', o.a1.orgToken, t), kob: await inList('follow-up', o.b1.orgToken, t), head: await inList('follow-up', o.hb.orgToken, t) },
  });
  assert.deepEqual(await where(), { todo: { r: false, kob: true, head: false }, follow: { r: true, kob: false, head: false } });
  await step(t, 'estimate', o.b1.orgToken, { hours: 3, minutes: 0 });
  assert.deepEqual(await where(), { todo: { r: true, kob: false, head: false }, follow: { r: false, kob: true, head: false } });
  await step(t, 'approve-time', o.a1.orgToken);
  assert.deepEqual(await where(), { todo: { r: false, kob: false, head: true }, follow: { r: true, kob: true, head: false } });
  await step(t, 'head-approve', o.hb.orgToken);
  assert.deepEqual(await where(), { todo: { r: false, kob: true, head: false }, follow: { r: true, kob: false, head: true } });
  await step(t, 'cancel', o.a1.orgToken);
  assert.deepEqual(await where(), { todo: { r: false, kob: false, head: false }, follow: { r: false, kob: false, head: false } });
});

test('[REQ-005][AC-23] rejected and sent back are in the Requester\'s Todo; Hold is in the assignee\'s', async () => {
  const o = await org('t23');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id]);
  const t1 = (await ticketOf(id, o.a1.orgToken, o.b1.id)).id;
  const t2 = (await ticketOf(id, o.a1.orgToken, o.b2.id)).id;
  await step(t1, 'reject', o.b1.orgToken, { reason: 'No' });
  assert.equal(await inList('todo', o.a1.orgToken, t1), true);
  await toHead(t2, o.b2, o.a1);
  await step(t2, 'head-decline', o.hb.orgToken);
  assert.equal(await inList('todo', o.a1.orgToken, t2), true);
  await step(t2, 'resend', o.a1.orgToken);
  await step(t2, 'estimate', o.b2.orgToken, { hours: 9, minutes: 0 });
  await step(t2, 'decline-time', o.a1.orgToken);
  assert.equal(await inList('todo', o.b2.orgToken, t2), true);
});

test('[REQ-005][AC-24] others cannot open the Task; a replaced assignee can only read it', async () => {
  const o = await org('t24');
  const other = await o.add('other');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal((await call('GET', `/tasks/${id}`, undefined, other.orgToken)).status, 404);
  assert.equal((await call('GET', `/tasks/${id}`, undefined, o.orgToken)).status, 404); // admin
  assert.equal((await call('GET', `/tasks/${id}`, undefined, o.hb.orgToken)).status, 404); // design S6: not yet the head's turn
  await step(t.id, 'reject', o.b1.orgToken, { reason: 'No time' });
  await step(t.id, 'reassign', o.a1.orgToken, { userId: o.b2.id });
  const d = await details(id, o.b1.orgToken);
  assert.ok(d.tickets.every((x) => x.actions.length === 0));
  assert.equal((await call('POST', `/tickets/${t.id}/estimate`, { hours: 1, minutes: 0 }, o.b1.orgToken)).status, 403);
});

test('[REQ-005] concurrency: an edit racing an estimate leaves either an edit before the estimate or a refused edit', async () => {
  const o = await org('tc1');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  const [edit, est] = await Promise.all([
    call('PATCH', `/tasks/${id}`, { title: 'Raced' }, o.a1.orgToken),
    call('POST', `/tickets/${t.id}/estimate`, { hours: 1, minutes: 0 }, o.b1.orgToken),
  ]);
  assert.equal(est.status, 200);
  assert.ok([200, 409].includes(edit.status), JSON.stringify(edit.body));
  const revisions = await withOrg(o.admin.id, o.orgId, (tx) => tx.taskRevision.count({ where: { taskId: id } }));
  assert.equal(revisions, edit.status === 200 ? 2 : 1);
});

test('[REQ-005] concurrency: two resends of two Tickets at once get distinct revision numbers', async () => {
  const o = await org('tc2');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id]);
  const t1 = await ticketOf(id, o.a1.orgToken, o.b1.id);
  const t2 = await ticketOf(id, o.a1.orgToken, o.b2.id);
  await step(t1.id, 'reject', o.b1.orgToken, { reason: 'a' });
  await step(t2.id, 'reject', o.b2.orgToken, { reason: 'b' });
  const results = await Promise.all([
    call('POST', `/tickets/${t1.id}/resend`, { details: 'one' }, o.a1.orgToken),
    call('POST', `/tickets/${t2.id}/resend`, { details: 'two' }, o.a1.orgToken),
  ]);
  assert.deepEqual(results.map((r) => r.status), [200, 200]);
  const revs = await withOrg(o.admin.id, o.orgId, (tx) => tx.taskRevision.findMany({ where: { taskId: id }, orderBy: { revision: 'asc' } }));
  assert.deepEqual(revs.map((r) => r.revision), [1, 2, 3]);
});
