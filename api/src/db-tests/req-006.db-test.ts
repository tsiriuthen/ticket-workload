// REQ-006 integration tests (shares the REQ-005 fixture) against a migrated and seeded database (npm run test:db).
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

/** Take a Ticket from waiting for estimate to in progress: estimate, approve the time, head approves, start. */
async function toWork(o: Org, ticketId: string, assignee: Member, requester: { orgToken: string }, head: Member) {
  await toHead(ticketId, assignee, requester);
  await step(ticketId, 'head-approve', head.orgToken);
  await step(ticketId, 'start', assignee.orgToken);
}

const solution = { solution: 'Fixed the monthly query' };

test('[REQ-006][AC-1] approval leads to waiting to start; Start makes it in progress with a start time', async () => {
  const o = await org('w1');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toHead(t.id, o.b1, o.a1);
  await step(t.id, 'head-approve', o.hb.orgToken);
  assert.equal((await ticketOf(id, o.a1.orgToken, o.b1.id)).status, 'WAITING_START');
  assert.equal((await call('POST', `/tickets/${t.id}/start`, undefined, o.a1.orgToken)).status, 403); // only the assignee
  await step(t.id, 'start', o.b1.orgToken);
  const after = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal(after.status, 'IN_PROGRESS');
  assert.ok(after.startedAt);
});

test('[REQ-006][AC-2] a direct head as Requester: waiting to start at once', async () => {
  const o = await org('w2');
  const id = await openTask(o, o.hb.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.hb.orgToken, o.b1.id);
  await toHead(t.id, o.b1, o.hb);
  assert.equal((await ticketOf(id, o.hb.orgToken, o.b1.id)).status, 'WAITING_START');
});

test('[REQ-006][AC-3] a solution is required and at most 500 characters', async () => {
  const o = await org('w3');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toWork(o, t.id, o.b1, o.a1, o.hb);
  assert.equal((await step(t.id, 'submit', o.b1.orgToken, { solution: ' ' }, 400)).code, 'SOLUTION_REQUIRED');
  assert.equal((await step(t.id, 'submit', o.b1.orgToken, { solution: 'x'.repeat(501) }, 400)).details.fields.solution, 'TOO_LONG');
  await step(t.id, 'submit', o.b1.orgToken, solution);
  const seen = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal(seen.status, 'SUBMITTED');
  assert.equal(seen.solution, 'Fixed the monthly query');
});

test('[REQ-006][AC-4] accepting makes the Ticket done with its start and finish times', async () => {
  const o = await org('w4');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toWork(o, t.id, o.b1, o.a1, o.hb);
  await step(t.id, 'submit', o.b1.orgToken, solution);
  assert.equal((await call('POST', `/tickets/${t.id}/accept`, undefined, o.b1.orgToken)).status, 403); // only the Requester
  await step(t.id, 'accept', o.a1.orgToken);
  const done = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal(done.status, 'DONE');
  assert.ok(done.startedAt && done.doneAt);
  assert.ok(new Date(done.doneAt).getTime() >= new Date(done.startedAt).getTime());
});

test('[REQ-006][AC-5] returning needs a note; the assignee sees it', async () => {
  const o = await org('w5');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toWork(o, t.id, o.b1, o.a1, o.hb);
  await step(t.id, 'submit', o.b1.orgToken, solution);
  assert.equal((await step(t.id, 'return', o.a1.orgToken, { note: '' }, 400)).code, 'NOTE_REQUIRED');
  await step(t.id, 'return', o.a1.orgToken, { note: 'Totals still wrong' });
  const seen = await ticketOf(id, o.b1.orgToken, o.b1.id);
  assert.equal(seen.status, 'RECHECK');
  assert.equal(seen.note, 'Totals still wrong');
});

test('[REQ-006][AC-6] restarting after Recheck is a new start, any number of times', async () => {
  const o = await org('w6');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toWork(o, t.id, o.b1, o.a1, o.hb);
  const firstStart = (await ticketOf(id, o.a1.orgToken, o.b1.id)).startedAt;
  for (let round = 1; round <= 3; round++) {
    await step(t.id, 'submit', o.b1.orgToken, solution);
    await step(t.id, 'return', o.a1.orgToken, { note: `Round ${round}` });
    await step(t.id, 'restart', o.b1.orgToken);
  }
  const now = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal(now.status, 'IN_PROGRESS');
  assert.equal(now.estimateMinutes, 240);
  assert.ok(new Date(now.startedAt).getTime() > new Date(firstStart).getTime());
  const starts = (await details(id, o.a1.orgToken)).history.filter((h) => h.action === 'STARTED' || h.action === 'RESTARTED');
  assert.equal(starts.length, 4);
});

test('[REQ-006][AC-7] a done Ticket stays done; a new Ticket may go to the same person', async () => {
  const o = await org('w7');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toWork(o, t.id, o.b1, o.a1, o.hb);
  await step(t.id, 'submit', o.b1.orgToken, solution);
  await step(t.id, 'accept', o.a1.orgToken);
  assert.equal((await call('POST', `/tickets/${t.id}/cancel`, undefined, o.a1.orgToken)).status, 409);
  assert.deepEqual((await details(id, o.a1.orgToken)).tickets[0].actions, []);
  const r = await call('POST', `/tasks/${id}/tickets`, { assigneeUserIds: [o.b1.id] }, o.a1.orgToken);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const d = await details(id, o.a1.orgToken);
  assert.deepEqual(d.tickets.map((x) => x.status), ['DONE', 'WAITING_ESTIMATE']);
});

test('[REQ-006][AC-8] a transfer to a teammate: waits, then the new person waits to start with the same estimate', async () => {
  const o = await org('w8');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toWork(o, t.id, o.b1, o.a1, o.hb);
  await step(t.id, 'transfer', o.b1.orgToken, { userId: o.b2.id });
  let seen = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal(seen.status, 'WAITING_TRANSFER');
  assert.equal(seen.transferTo.userId, o.b2.id);
  assert.equal((await call('GET', `/tasks/${id}`, undefined, o.b2.orgToken)).status, 200); // BR-15: reads while asked
  await step(t.id, 'transfer/accept', o.b2.orgToken);
  const d = await details(id, o.a1.orgToken);
  assert.equal(d.tickets[0].assignee.userId, o.b2.id);
  assert.equal(d.tickets[0].status, 'WAITING_START');
  assert.equal(d.tickets[0].estimateMinutes, 240);
  assert.equal(d.tickets[0].startedAt, null);
  const old = await details(id, o.b1.orgToken); // still reads, cannot act
  assert.ok(old.tickets.every((x) => x.actions.length === 0));
  await step(t.id, 'start', o.b2.orgToken);
  seen = await ticketOf(id, o.a1.orgToken, o.b2.id);
  assert.equal(seen.status, 'IN_PROGRESS');
  assert.ok(seen.startedAt);
});

test('[REQ-006][AC-9] waiting for estimate and Recheck keep their step after a transfer', async () => {
  const o = await org('w9');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await step(t.id, 'transfer', o.b1.orgToken, { userId: o.b2.id });
  await step(t.id, 'transfer/accept', o.b2.orgToken);
  assert.equal((await ticketOf(id, o.a1.orgToken, o.b2.id)).status, 'WAITING_ESTIMATE');
  const id2 = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t2 = await ticketOf(id2, o.a1.orgToken, o.b1.id);
  await toWork(o, t2.id, o.b1, o.a1, o.hb);
  await step(t2.id, 'submit', o.b1.orgToken, solution);
  await step(t2.id, 'return', o.a1.orgToken, { note: 'Check totals' });
  await step(t2.id, 'transfer', o.b1.orgToken, { userId: o.b2.id });
  await step(t2.id, 'transfer/accept', o.b2.orgToken);
  const r = await ticketOf(id2, o.b2.orgToken, o.b2.id);
  assert.equal(r.status, 'RECHECK');
  assert.equal(r.note, 'Check totals');
});

test('[REQ-006][AC-10] a declined or cancelled transfer goes back to the earlier step', async () => {
  const o = await org('w10');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toWork(o, t.id, o.b1, o.a1, o.hb);
  await step(t.id, 'transfer', o.b1.orgToken, { userId: o.b2.id });
  await step(t.id, 'transfer/decline', o.b2.orgToken);
  let seen = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal(seen.status, 'IN_PROGRESS');
  assert.equal(seen.transferTo, null);
  assert.equal((await call('GET', `/tasks/${id}`, undefined, o.b2.orgToken)).status, 404); // no longer asked
  await step(t.id, 'transfer', o.b1.orgToken, { userId: o.b2.id });
  await step(t.id, 'transfer/cancel', o.b1.orgToken);
  seen = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal(seen.status, 'IN_PROGRESS');
});

test('[REQ-006][AC-11] only the same team; not to the head; not without a team', async () => {
  const o = await org('w11');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  assert.equal((await step(t.id, 'transfer', o.b1.orgToken, { userId: o.ha.id }, 400)).code, 'TRANSFER_NOT_SAME_TEAM');
  assert.equal((await step(t.id, 'transfer', o.b1.orgToken, { userId: o.hb.id }, 400)).code, 'TRANSFER_NOT_SAME_TEAM'); // head sits in the parent
  const loner = await o.add('loner');
  const id2 = await openTask(o, o.a1.orgToken, [loner.id]);
  const t2 = await ticketOf(id2, o.a1.orgToken, loner.id);
  assert.equal((await step(t2.id, 'transfer', loner.orgToken, { userId: o.b2.id }, 400)).code, 'TRANSFER_NO_TEAM');
});

test('[REQ-006][AC-12] only waiting for estimate, waiting to start, in progress and Recheck can be transferred', async () => {
  const o = await org('w12');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await step(t.id, 'estimate', o.b1.orgToken, { hours: 4, minutes: 0 });
  await step(t.id, 'transfer', o.b1.orgToken, { userId: o.b2.id }, 409); // waiting for the Requester
  await step(t.id, 'approve-time', o.a1.orgToken);
  await step(t.id, 'head-approve', o.hb.orgToken);
  await step(t.id, 'transfer', o.b1.orgToken, { userId: o.b2.id }); // waiting to start
  await step(t.id, 'transfer/cancel', o.b1.orgToken);
  await step(t.id, 'start', o.b1.orgToken);
  await step(t.id, 'submit', o.b1.orgToken, solution);
  await step(t.id, 'transfer', o.b1.orgToken, { userId: o.b2.id }, 409); // submitted
});

test('[REQ-006][AC-13] adding Tickets; not to a done Task or in a project on hold', async () => {
  const o = await org('w13');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  assert.equal((await call('POST', `/tasks/${id}/tickets`, { assigneeUserIds: [o.b2.id] }, o.b1.orgToken)).status, 403); // only the Requester
  assert.equal((await call('POST', `/tasks/${id}/tickets`, { assigneeUserIds: [o.b2.id] }, o.a1.orgToken)).status, 201);
  assert.equal((await call('POST', `/tasks/${id}/tickets`, { assigneeUserIds: [o.b2.id] }, o.a1.orgToken)).body.code, 'ASSIGNEE_DUPLICATE');
  let d = await details(id, o.a1.orgToken);
  assert.deepEqual(d.tickets.map((x) => x.status), ['WAITING_ESTIMATE', 'WAITING_ESTIMATE']);
  // done Task
  for (const x of d.tickets) await step(x.id, 'cancel', o.a1.orgToken);
  const id2 = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t2 = await ticketOf(id2, o.a1.orgToken, o.b1.id);
  await toWork(o, t2.id, o.b1, o.a1, o.hb);
  await step(t2.id, 'submit', o.b1.orgToken, solution);
  await step(t2.id, 'accept', o.a1.orgToken);
  assert.equal((await call('POST', `/tasks/${id2}/mark-done`, undefined, o.a1.orgToken)).status, 200);
  assert.equal((await call('POST', `/tasks/${id2}/tickets`, { assigneeUserIds: [o.b2.id] }, o.a1.orgToken)).body.code, 'TASK_CLOSED');
  // project on hold
  const id3 = await openTask(o, o.a1.orgToken, [o.b1.id]);
  assert.equal((await call('POST', `/projects/${o.projectId}/status`, { action: 'HOLD' }, o.orgToken)).status, 200);
  assert.equal((await call('POST', `/tasks/${id3}/tickets`, { assigneeUserIds: [o.b2.id] }, o.a1.orgToken)).body.code, 'PROJECT_NOT_OPEN_FOR_TASKS');
  d = await details(id, o.a1.orgToken);
  assert.equal(d.task.status, 'CANCELLED');
});

test('[REQ-006][AC-14] Task status with done, submitted and Recheck; only the Requester marks done, once', async () => {
  const o = await org('w14');
  const b3 = await o.add('b3');
  await o.place(b3.id, o.teamB);
  const id = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id, b3.id]);
  const d0 = await details(id, o.a1.orgToken);
  const [t1, t2, t3] = [o.b1, o.b2, b3].map((m) => d0.tickets.find((t) => t.assignee.userId === m.id));
  const status = async () => (await details(id, o.a1.orgToken)).task.status;
  await toWork(o, t1.id, o.b1, o.a1, o.hb);
  await step(t1.id, 'submit', o.b1.orgToken, solution);
  await step(t1.id, 'accept', o.a1.orgToken);
  await toWork(o, t2.id, o.b2, o.a1, o.hb);
  await step(t2.id, 'submit', o.b2.orgToken, solution);
  await toWork(o, t3.id, b3, o.a1, o.hb);
  await step(t3.id, 'submit', b3.orgToken, solution);
  await step(t3.id, 'return', o.a1.orgToken, { note: 'Again' });
  assert.equal(await status(), 'IN_PROGRESS'); // done, submitted, Recheck
  await step(t2.id, 'accept', o.a1.orgToken);
  await step(t3.id, 'cancel', o.a1.orgToken);
  assert.equal(await status(), 'ALL_DONE');
  assert.equal((await details(id, o.a1.orgToken)).task.canMarkDone, true);
  assert.equal((await call('POST', `/tasks/${id}/mark-done`, undefined, o.b1.orgToken)).status, 403);
  assert.equal((await call('POST', `/tasks/${id}/mark-done`, undefined, o.a1.orgToken)).status, 200);
  assert.equal(await status(), 'DONE');
  assert.equal((await call('POST', `/tasks/${id}/mark-done`, undefined, o.a1.orgToken)).body.code, 'TASK_NOT_ALL_DONE');
});

test('[REQ-006][AC-15] the new steps can be cancelled', async () => {
  const o = await org('w15');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id]);
  const t1 = await ticketOf(id, o.a1.orgToken, o.b1.id);
  const t2 = await ticketOf(id, o.a1.orgToken, o.b2.id);
  await toHead(t1.id, o.b1, o.a1);
  await step(t1.id, 'head-approve', o.hb.orgToken);
  await step(t1.id, 'cancel', o.a1.orgToken); // waiting to start
  await toWork(o, t2.id, o.b2, o.a1, o.hb);
  const b3 = await o.add('b3');
  await o.place(b3.id, o.teamB);
  await step(t2.id, 'transfer', o.b2.orgToken, { userId: b3.id });
  await step(t2.id, 'cancel', o.a1.orgToken); // waiting for transfer
  const d = await details(id, o.a1.orgToken);
  assert.deepEqual(d.tickets.map((x) => x.status), ['CANCELLED', 'CANCELLED']);
  assert.equal((await call('GET', `/tasks/${id}`, undefined, b3.orgToken)).status, 404); // the request ended
  // submitted and Recheck
  const id2 = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id]);
  const s1 = await ticketOf(id2, o.a1.orgToken, o.b1.id);
  const s2 = await ticketOf(id2, o.a1.orgToken, o.b2.id);
  await toWork(o, s1.id, o.b1, o.a1, o.hb);
  await step(s1.id, 'submit', o.b1.orgToken, solution);
  await step(s1.id, 'cancel', o.a1.orgToken);
  await toWork(o, s2.id, o.b2, o.a1, o.hb);
  await step(s2.id, 'submit', o.b2.orgToken, solution);
  await step(s2.id, 'return', o.a1.orgToken, { note: 'No' });
  await step(s2.id, 'cancel', o.a1.orgToken);
});

test('[REQ-006][AC-16] Todo and Follow up through start, submit, Recheck, done and all work done', async () => {
  const o = await org('w16');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = (await ticketOf(id, o.a1.orgToken, o.b1.id)).id;
  await toHead(t, o.b1, o.a1);
  await step(t, 'head-approve', o.hb.orgToken);
  assert.equal(await inList('todo', o.b1.orgToken, t), true); // waiting to start
  await step(t, 'start', o.b1.orgToken);
  await step(t, 'submit', o.b1.orgToken, solution);
  assert.equal(await inList('todo', o.a1.orgToken, t), true);
  assert.equal(await inList('follow-up', o.b1.orgToken, t), true);
  await step(t, 'return', o.a1.orgToken, { note: 'Again' });
  assert.equal(await inList('todo', o.b1.orgToken, t), true);
  assert.equal(await inList('follow-up', o.a1.orgToken, t), true);
  await step(t, 'restart', o.b1.orgToken);
  await step(t, 'submit', o.b1.orgToken, solution);
  await step(t, 'accept', o.a1.orgToken);
  for (const token of [o.a1.orgToken, o.b1.orgToken, o.hb.orgToken]) {
    assert.equal(await inList('todo', token, t), false);
    assert.equal(await inList('follow-up', token, t), false);
  }
  const todo = (await call('GET', '/me/todo', undefined, o.a1.orgToken)).body.items as any[];
  assert.ok(todo.some((x) => x.kind === 'MARK_DONE' && x.taskId === id));
  await step(t, 'transfer', o.b1.orgToken, { userId: o.b2.id }, 409); // done is final
  await call('POST', `/tasks/${id}/mark-done`, undefined, o.a1.orgToken);
  assert.ok(!((await call('GET', '/me/todo', undefined, o.a1.orgToken)).body.items as any[]).some((x) => x.taskId === id));
});

test('[REQ-006][AC-17] the history shows every work step with the solution and the note', async () => {
  const o = await org('w17');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = (await ticketOf(id, o.a1.orgToken, o.b1.id)).id;
  await toWork(o, t, o.b1, o.a1, o.hb);
  await step(t, 'submit', o.b1.orgToken, solution);
  await step(t, 'return', o.a1.orgToken, { note: 'Totals' });
  await step(t, 'restart', o.b1.orgToken);
  await step(t, 'submit', o.b1.orgToken, { solution: 'Totals fixed' });
  await step(t, 'accept', o.a1.orgToken);
  const h = (await details(id, o.a1.orgToken)).history;
  for (const a of ['STARTED', 'SUBMITTED', 'RETURNED', 'RESTARTED', 'ACCEPTED']) assert.ok(h.some((x) => x.action === a && x.actor), a);
  assert.ok(h.some((x) => x.action === 'RETURNED' && x.details.note === 'Totals'));
  assert.ok(h.some((x) => x.action === 'SUBMITTED' && x.details.solution === 'Totals fixed'));
  const events = await withOrg(o.admin.id, o.orgId, (tx) => tx.outboxEvent.count({ where: { type: 'task.ticket-changed.v1', aggregateId: id } }));
  assert.ok(events >= 8); // design T3
});

test('[REQ-006][AC-18] closing a project cancels live Tickets; done Tickets stay done', async () => {
  const o = await org('w18');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id]);
  const t1 = await ticketOf(id, o.a1.orgToken, o.b1.id);
  const t2 = await ticketOf(id, o.a1.orgToken, o.b2.id);
  await toWork(o, t1.id, o.b1, o.a1, o.hb);
  await step(t1.id, 'submit', o.b1.orgToken, solution);
  await step(t1.id, 'accept', o.a1.orgToken);
  await toWork(o, t2.id, o.b2, o.a1, o.hb);
  assert.equal((await call('GET', `/tasks/open-count?projectId=${o.projectId}`, undefined, o.orgToken)).body.openTasks, 1);
  assert.equal((await call('POST', `/projects/${o.projectId}/status`, { action: 'CLOSE' }, o.orgToken)).status, 200);
  while ((await events.dispatchOnce(quiet)) > 0);
  const d = await details(id, o.a1.orgToken);
  const byId = new Map(d.tickets.map((x) => [x.id, x.status]));
  assert.equal(byId.get(t1.id), 'DONE');
  assert.equal(byId.get(t2.id), 'CANCELLED');
});

test('[REQ-006] concurrency: accept and cancel at once, accept transfer and cancel transfer at once', async () => {
  const o = await org('wc1');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toWork(o, t.id, o.b1, o.a1, o.hb);
  await step(t.id, 'transfer', o.b1.orgToken, { userId: o.b2.id });
  const pair = await Promise.all([
    call('POST', `/tickets/${t.id}/transfer/accept`, undefined, o.b2.orgToken),
    call('POST', `/tickets/${t.id}/transfer/cancel`, undefined, o.b1.orgToken),
  ]);
  assert.deepEqual(pair.map((r) => r.status).sort(), [200, 409]);
  const owner = (await details(id, o.a1.orgToken)).tickets[0].assignee.userId;
  const ownerToken = owner === o.b2.id ? o.b2.orgToken : o.b1.orgToken;
  const now = (await details(id, o.a1.orgToken)).tickets[0].status;
  if (now === 'WAITING_START') await step(t.id, 'start', ownerToken);
  await step(t.id, 'submit', ownerToken, solution);
  const race = await Promise.all([call('POST', `/tickets/${t.id}/accept`, undefined, o.a1.orgToken), call('POST', `/tickets/${t.id}/cancel`, undefined, o.a1.orgToken)]);
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
});

test('[REQ-006] concurrency: Mark as Done racing an added Ticket leaves a consistent Task', async () => {
  const o = await org('wc2');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = await ticketOf(id, o.a1.orgToken, o.b1.id);
  await toWork(o, t.id, o.b1, o.a1, o.hb);
  await step(t.id, 'submit', o.b1.orgToken, solution);
  await step(t.id, 'accept', o.a1.orgToken);
  const [mark, add] = await Promise.all([
    call('POST', `/tasks/${id}/mark-done`, undefined, o.a1.orgToken),
    call('POST', `/tasks/${id}/tickets`, { assigneeUserIds: [o.b2.id] }, o.a1.orgToken),
  ]);
  const d = await details(id, o.a1.orgToken);
  if (mark.status === 200) {
    assert.equal(add.status, 409);
    assert.equal(d.task.status, 'DONE');
  } else {
    assert.equal(add.status, 201);
    assert.equal(d.task.status, 'PENDING');
  }
});
