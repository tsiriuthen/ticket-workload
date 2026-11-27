// REQ-008 integration tests (shares the REQ-005 fixture) against a migrated and seeded database (npm run test:db).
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

// ---------------------------------------------------------------------------------------------------------------
// REQ-008 helpers
// ---------------------------------------------------------------------------------------------------------------

/** Deliver every waiting event, as the dispatcher would (notifications are written by event handlers). */
const drain = async () => {
  while ((await events.dispatchOnce(quiet)) > 0);
};

async function bell(token: string, query = '') {
  const r = await call('GET', `/notifications${query}`, undefined, token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body as { items: any[]; unread: number; hasMore: boolean };
}

/** Notifications about one Task, optionally of one type and step. */
async function about(token: string, taskId: string, type?: string, to?: string) {
  return (await bell(token)).items.filter((n) => n.data.taskId === taskId && (!type || n.type === type) && (!to || n.data.to === to));
}

const BKK = 7 * 3_600_000;
/** A Bangkok wall-clock time `days` from today, as an instant. */
function bangkok(days: number, hhmm: string): Date {
  const local = new Date(Date.now() + BKK + days * 86_400_000).toISOString().slice(0, 10);
  return new Date(new Date(`${local}T${hhmm}:00Z`).getTime() - BKK);
}

// ---------------------------------------------------------------------------------------------------------------
// REQ-008 tests
// ---------------------------------------------------------------------------------------------------------------

test('[REQ-008][AC-1] the assignee is told a Task was assigned, with the Task to open', async () => {
  const o = await org('n1');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  await drain();
  const mine = await about(o.b1.orgToken, id, 'TICKET_STEP');
  assert.equal(mine.length, 1);
  assert.equal(mine[0].data.action, 'CREATED');
  assert.equal(mine[0].data.taskTitle, 'Fix the report');
  assert.equal(mine[0].actor.userId, o.a1.id);
  assert.equal(mine[0].readAt, null);
  assert.equal((await about(o.a1.orgToken, id)).length, 0); // BR-5: not the Requester who opened it
});

test('[REQ-008][AC-2] estimate tells the Requester; approving the time tells the head', async () => {
  const o = await org('n2');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = (await ticketOf(id, o.a1.orgToken, o.b1.id)).id;
  await step(t, 'estimate', o.b1.orgToken, { hours: 2, minutes: 0 });
  await drain();
  assert.equal((await about(o.a1.orgToken, id, 'TICKET_STEP', 'WAITING_REQUESTER')).length, 1);
  await step(t, 'approve-time', o.a1.orgToken);
  await drain();
  assert.equal((await about(o.hb.orgToken, id, 'TICKET_STEP', 'WAITING_HEAD')).length, 1);
});

test('[REQ-008][AC-3] submit tells the Requester; Recheck tells the assignee', async () => {
  const o = await org('n3');
  const { id, t } = await ticketAt(o, o.b1, 2, 'SUBMITTED');
  await drain();
  assert.equal((await about(o.a1.orgToken, id, 'TICKET_STEP', 'SUBMITTED')).length, 1);
  await step(t, 'return', o.a1.orgToken, { note: 'Again' });
  await drain();
  assert.equal((await about(o.b1.orgToken, id, 'TICKET_STEP', 'RECHECK')).length, 1);
});

test('[REQ-008][AC-4] a transfer request tells the person asked', async () => {
  const o = await org('n4');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = (await ticketOf(id, o.a1.orgToken, o.b1.id)).id;
  await step(t, 'transfer', o.b1.orgToken, { userId: o.b2.id });
  await drain();
  assert.equal((await about(o.b2.orgToken, id, 'TICKET_STEP', 'WAITING_TRANSFER')).length, 1);
});

test('[REQ-008][AC-5] a cancelled Ticket tells its assignee, by the Requester or by closing the project', async () => {
  const o = await org('n5');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  await step((await ticketOf(id, o.a1.orgToken, o.b1.id)).id, 'cancel', o.a1.orgToken);
  await drain();
  const byRequester = await about(o.b1.orgToken, id, 'TICKET_CANCELLED');
  assert.equal(byRequester.length, 1);
  assert.equal(byRequester[0].data.reason, 'REQUESTER');
  assert.equal(byRequester[0].data.taskTitle, 'Fix the report');

  const projectId = await o.project();
  const r = await call('POST', '/tasks', { projectId, title: 'Closing soon', details: 'x', assigneeUserIds: [o.b1.id, o.b2.id] }, o.a1.orgToken);
  assert.equal(r.status, 201);
  const closing = r.body.task.id as string;
  assert.equal((await call('POST', `/projects/${projectId}/status`, { action: 'CLOSE' }, o.orgToken)).status, 200);
  await drain();
  for (const m of [o.b1, o.b2]) {
    const n = await about(m.orgToken, closing, 'TICKET_CANCELLED');
    assert.equal(n.length, 1, 'one per Ticket (design S2)');
    assert.equal(n[0].data.reason, 'PROJECT_CLOSED');
  }
});

test('[REQ-008][AC-6] a head who opens and approves the time is not told about their own head step', async () => {
  const o = await org('n6');
  const id = await openTask(o, o.hb.orgToken, [o.b1.id]);
  const t = (await ticketOf(id, o.hb.orgToken, o.b1.id)).id;
  await step(t, 'estimate', o.b1.orgToken, { hours: 1, minutes: 0 });
  await step(t, 'approve-time', o.hb.orgToken); // the direct head: the head step is skipped (REQ-005 BR-13)
  await drain();
  assert.deepEqual((await about(o.hb.orgToken, id)).map((n) => n.data.to), ['WAITING_REQUESTER']);
});

test('[REQ-008][AC-7] read all clears the unread count; one can also be read alone', async () => {
  const o = await org('n7');
  for (let i = 0; i < 3; i++) await openTask(o, o.a1.orgToken, [o.b1.id]);
  await drain();
  const before = await bell(o.b1.orgToken);
  assert.ok(before.unread >= 3);
  const one = before.items.find((n) => n.type === 'TICKET_STEP');
  const r = await call('POST', `/notifications/${one.id}/read`, undefined, o.b1.orgToken);
  assert.equal(r.status, 200);
  assert.equal(r.body.unread, before.unread - 1);
  assert.equal((await call('POST', '/notifications/read-all', undefined, o.b1.orgToken)).status, 200);
  const after = await bell(o.b1.orgToken);
  assert.equal(after.unread, 0);
  assert.ok(after.items.every((n) => n.readAt !== null));
  // someone else's notification cannot be read
  assert.equal((await call('POST', `/notifications/${one.id}/read`, undefined, o.b2.orgToken)).status, 404);
});

test('[REQ-008][AC-8][AC-13] each organisation sees its own; an invitation shows in every organisation', async () => {
  const a = await org('n8a');
  const b = await org('n8b');
  // B invites b1 of A, who has an account (AC-13)
  const inv = await call('POST', '/invitations', { email: a.b1.email }, b.orgToken);
  assert.equal(inv.status, 201, JSON.stringify(inv.body));
  await drain();
  const inA = (await bell(a.b1.orgToken)).items.filter((n) => n.type === 'INVITED' && n.data.invitationId === inv.body.invitation.id);
  assert.equal(inA.length, 1);
  assert.equal(inA[0].data.organizationName, `n8b Co ${run}`);

  // b1 joins B and is given work there; A does not show it (AC-8)
  assert.equal((await call('POST', `/me/invitations/${inv.body.invitation.id}/accept`, undefined, a.b1.token)).status, 200);
  const inB = await choose(a.b1.token, b.orgId);
  const id = await openTask(b, b.a1.orgToken, [a.b1.id]);
  await drain();
  assert.equal((await about(inB, id, 'TICKET_STEP')).length, 1);
  assert.equal((await about(a.b1.orgToken, id)).length, 0);
  // the stream of A does not carry B's rows either (checked in AC-11 by organisation filter)
});

test('[REQ-008][AC-9] remind the assignee once a day; nothing to remind while in progress', async () => {
  const o = await org('n9');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = (await ticketOf(id, o.a1.orgToken, o.b1.id)).id;
  assert.deepEqual((await ticketOf(id, o.a1.orgToken, o.b1.id)).remind, { target: 'ASSIGNEE', againAt: null });
  assert.equal((await ticketOf(id, o.b1.orgToken, o.b1.id)).remind, null); // only the Requester
  await step(t, 'remind', o.b2.orgToken, undefined, 404); // not involved
  await step(t, 'remind', o.b1.orgToken, undefined, 403); // involved, not the Requester
  const first = await step(t, 'remind', o.a1.orgToken);
  assert.equal(first.target, 'ASSIGNEE');
  const again = await call('POST', `/tickets/${t}/remind`, undefined, o.a1.orgToken);
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'REMIND_TOO_SOON');
  assert.ok(again.body.details.againAt);
  assert.ok((await ticketOf(id, o.a1.orgToken, o.b1.id)).remind.againAt);
  await drain();
  assert.equal((await about(o.b1.orgToken, id, 'REMINDER')).length, 1);

  // 24 hours later it may be reminded again
  await withOrg(o.a1.id, o.orgId, (tx) => tx.ticket.update({ where: { id: t }, data: { lastRemindedAt: new Date(Date.now() - 24 * 3_600_000 - 1000) } }));
  await step(t, 'remind', o.a1.orgToken);

  const work = await ticketAt(o, o.b2, 1, 'IN_PROGRESS');
  assert.equal((await ticketOf(work.id, o.a1.orgToken, o.b2.id)).remind, null);
  assert.equal((await call('POST', `/tickets/${work.t}/remind`, undefined, o.a1.orgToken)).body.code, 'REMIND_NOT_ALLOWED');
});

test('[REQ-008][AC-10] remind the head while the Ticket waits for head approval', async () => {
  const o = await org('n10');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  const t = (await ticketOf(id, o.a1.orgToken, o.b1.id)).id;
  await toHead(t, o.b1, o.a1);
  assert.equal((await ticketOf(id, o.a1.orgToken, o.b1.id)).remind.target, 'HEAD');
  await step(t, 'remind', o.a1.orgToken);
  await drain();
  const n = await about(o.hb.orgToken, id, 'REMINDER');
  assert.equal(n.length, 1);
  assert.equal(n[0].data.target, 'HEAD');
  assert.equal((await about(o.b1.orgToken, id, 'REMINDER')).length, 0);
});

test('[REQ-008][AC-12] roles and project positions tell the member', async () => {
  const o = await org('n12');
  assert.equal((await call('PATCH', `/members/${o.b1.id}/roles`, { admin: true }, o.orgToken)).status, 200);
  assert.equal((await call('PUT', `/projects/${o.projectId}/positions`, { managers: [o.b1.id], seniors: [] }, o.orgToken)).status, 200);
  assert.equal((await call('PUT', `/projects/${o.projectId}/positions`, { managers: [], seniors: [] }, o.orgToken)).status, 200);
  await drain();
  const items = (await bell(o.b1.orgToken)).items;
  const roles = items.filter((n) => n.type === 'ROLES_CHANGED');
  assert.equal(roles.length, 1);
  assert.deepEqual(roles[0].data.roles, { admin: true, executive: false });
  const positions = items.filter((n) => n.type === 'POSITION_CHANGED' && n.data.projectId === o.projectId).map((n) => `${n.data.position}:${n.data.change}`);
  assert.deepEqual(positions.sort(), ['MANAGER:ADDED', 'MANAGER:REMOVED']);
});

test('[REQ-008][AC-11] an open stream receives a new notification without reloading', async () => {
  const o = await org('n11');
  await drain(); // the invitations of the fixture, before the stream opens
  await server.start();
  const controller = new AbortController();
  try {
    const port = server.info.port;
    const res = await fetch(`http://127.0.0.1:${port}/notifications/stream`, { headers: { authorization: `Bearer ${o.b1.orgToken}`, 'accept-encoding': 'gzip' }, signal: controller.signal });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /text\/event-stream/);
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let text = '';
    const readUntil = async (needle: string) => {
      const deadline = Date.now() + 10_000;
      while (!text.includes(needle)) {
        if (Date.now() > deadline) throw new Error(`stream timed out waiting for ${needle}: ${text}`);
        const { value, done } = await reader.read();
        if (done) throw new Error('stream ended');
        text += decoder.decode(value, { stream: true });
      }
    };
    await readUntil(': connected');
    const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
    await drain();
    await readUntil(`"taskId":"${id}"`);
    await readUntil('\n\n');
    const sent = text
      .split('\n\n')
      .filter((block) => block.startsWith('event: notification\ndata: '))
      .map((block) => JSON.parse(block.slice('event: notification\ndata: '.length)));
    const mine = sent.find((n) => n.data.taskId === id);
    assert.equal(mine?.type, 'TICKET_STEP');
    assert.equal(mine?.actorUserId, o.a1.id);
  } finally {
    controller.abort();
    await server.stop({ timeout: 1000 });
  }
});

test('[REQ-008][AC-14] due today: 08:00 to every unfinished Ticket, 30 minutes before only to those not done; once', async () => {
  const { runDueReminders } = await import('../modules/tasks/due-reminders.ts');
  const o = await org('n14');
  const dueAt = bangkok(20, '17:00');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id, o.b2.id], { dueAt: dueAt.toISOString() });
  const go = async (assignee: Member) => {
    const t = (await ticketOf(id, o.a1.orgToken, assignee.id)).id;
    await step(t, 'estimate', assignee.orgToken, { hours: 1, minutes: 0 });
    await step(t, 'approve-time', o.a1.orgToken);
    await step(t, 'head-approve', o.hb.orgToken);
    await step(t, 'start', assignee.orgToken);
    return t;
  };
  await go(o.b1);
  const t2 = await go(o.b2);

  await runDueReminders(bangkok(20, '07:59'));
  await drain();
  assert.equal((await about(o.b1.orgToken, id, 'DUE_TODAY')).length, 0);
  await runDueReminders(bangkok(20, '08:00'));
  await runDueReminders(bangkok(20, '08:01')); // a second run sends nothing more
  await drain();
  for (const m of [o.b1, o.b2]) assert.equal((await about(m.orgToken, id, 'DUE_TODAY')).length, 1);

  await step(t2, 'submit', o.b2.orgToken, { solution: 'Done' });
  await step(t2, 'accept', o.a1.orgToken);
  await runDueReminders(bangkok(20, '16:30'));
  await runDueReminders(bangkok(20, '16:45'));
  await drain();
  assert.equal((await about(o.b1.orgToken, id, 'DUE_SOON')).length, 1);
  assert.equal((await about(o.b2.orgToken, id, 'DUE_SOON')).length, 0);
  assert.equal((await about(o.a1.orgToken, id, 'DUE_SOON')).length, 0); // the Requester is not an assignee
});

test('[REQ-008][AC-15] older than 30 days is not listed and is cleaned up; a user deletes their own', async () => {
  const { cleanupNotifications } = await import('../modules/notifications/index.ts');
  const o = await org('n15');
  const old = await withOrg(o.b1.id, o.orgId, (tx) =>
    tx.notification.create({ data: { organizationId: o.orgId, userId: o.b1.id, type: 'REMINDER', data: { taskId: 'old', taskTitle: 'Old' }, createdAt: new Date(Date.now() - 31 * 86_400_000) } }),
  );
  assert.equal((await bell(o.b1.orgToken)).items.some((n) => n.id === old.id), false);
  await cleanupNotifications();
  assert.equal(await withOrg(o.b1.id, o.orgId, (tx) => tx.notification.count({ where: { id: old.id } })), 0);

  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  await drain();
  const [mine] = await about(o.b1.orgToken, id);
  assert.equal((await call('DELETE', `/notifications/${mine.id}`, undefined, o.b2.orgToken)).status, 404); // not theirs
  assert.equal((await call('DELETE', `/notifications/${mine.id}`, undefined, o.b1.orgToken)).status, 204);
  assert.equal((await about(o.b1.orgToken, id)).length, 0);
});

test('[REQ-008] a redelivered event adds no second notification', async () => {
  const o = await org('nr');
  const id = await openTask(o, o.a1.orgToken, [o.b1.id]);
  await drain();
  assert.equal((await about(o.a1.orgToken, id)).length, 0); // the Requester who opened it
  await prisma.outboxEvent.updateMany({ where: { aggregateId: id, type: 'task.ticket-changed.v1' }, data: { publishedAt: null } });
  await drain();
  assert.equal((await about(o.b1.orgToken, id)).length, 1);
});

test('[REQ-008] pages of 30, newest first', async () => {
  const o = await org('np');
  for (let i = 0; i < 31; i++) {
    await withOrg(o.b1.id, o.orgId, (tx) => tx.notification.create({ data: { organizationId: o.orgId, userId: o.b1.id, type: 'REMINDER', data: { taskId: `p${i}` }, createdAt: new Date(Date.now() - (i + 1) * 60_000) } }));
  }
  const first = await bell(o.b1.orgToken);
  assert.equal(first.items.length, 30);
  assert.equal(first.hasMore, true);
  const next = await bell(o.b1.orgToken, `?before=${encodeURIComponent(first.items[29].createdAt)}`);
  assert.ok(next.items.length >= 1);
  assert.ok(next.items.every((n) => n.createdAt < first.items[29].createdAt));
});
