// REQ-004 integration tests against a migrated and seeded database (npm run test:db).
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

const emailFor = (label: string) => `${label}-${run}@example.com`;

async function signUp(label: string) {
  const email = emailFor(label);
  const res = await call('POST', '/accounts', { name: label, email, password: PASSWORD, phoneCountry: 'TH', phoneNumber: '0812345678', acceptedPolicy: true });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { email, token: res.body.token as string, id: res.body.user.id as string };
}

async function choose(token: string, orgId: string) {
  const res = await call('POST', '/session/organization', { organizationId: orgId }, token);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.token as string;
}

/** An organisation with code ABC (unless given), its admin, and helpers. */
async function org(label: string, code = 'ABC') {
  const admin = await signUp(label);
  const res = await call('POST', '/organizations', { name: `${label} Co ${run}`, code, packageCode: 'sample-small' }, admin.token);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const orgId = res.body.organization.id as string;
  const orgToken = res.body.token as string;

  async function add(who: string, roles: { admin?: boolean; executive?: boolean } = {}) {
    const user = await signUp(`${label}-${who}`);
    const inv = await call('POST', '/invitations', { email: user.email, ...roles }, orgToken);
    assert.equal(inv.status, 201, JSON.stringify(inv.body));
    assert.equal((await call('POST', `/me/invitations/${inv.body.invitation.id}/accept`, undefined, user.token)).status, 200);
    return { ...user, orgToken: await choose(user.token, orgId) };
  }

  async function project(token: string, body: Record<string, unknown>) {
    const r = await call('POST', '/projects', body, token);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return r.body.project as Record<string, any>;
  }

  const details = async (id: string, token = orgToken) => (await call('GET', `/projects/${id}`, undefined, token)).body;
  return { admin, orgId, orgToken, add, project, details };
}

test('[REQ-004][AC-1] an executive creates a project; it starts in development with a generated code', async () => {
  const o = await org('p1');
  const exec = await o.add('exec', { executive: true });
  const owner = await o.add('owner');
  const p = await o.project(exec.orgToken, { name: 'ระบบคลังสินค้า', startDate: '2026-03-01', ownerUserId: owner.id });
  assert.equal(p.status, 'IN_DEVELOPMENT');
  assert.equal(p.code, 'ABC-2026-0001');
  assert.equal(p.owner.userId, owner.id);
  const list = (await call('GET', '/projects', undefined, o.orgToken)).body.projects;
  assert.deepEqual(list.map((x: any) => x.name), ['ระบบคลังสินค้า']);
});

test('[REQ-004][AC-2] an admin creates a project; an employee cannot', async () => {
  const o = await org('p2');
  const emp = await o.add('emp');
  await o.project(o.orgToken, { name: 'A', startDate: '2026-01-01', ownerUserId: o.admin.id });
  const r = await call('POST', '/projects', { name: 'B', startDate: '2026-01-01', ownerUserId: emp.id }, emp.orgToken);
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'PROJECT_FORBIDDEN');
});

test('[REQ-004][AC-3] name, start date and owner are required', async () => {
  const o = await org('p3');
  const r = await call('POST', '/projects', { description: 'x' }, o.orgToken);
  assert.equal(r.status, 400);
  assert.deepEqual(r.body.details.fields, { name: 'REQUIRED', startDate: 'REQUIRED', ownerUserId: 'REQUIRED' });
});

test('[REQ-004][AC-4][AC-5] name and code are unique in the organisation; spacing differs; other organisations may reuse; code editable', async () => {
  const o = await org('p4');
  const b = await org('p4b');
  const first = await o.project(o.orgToken, { name: 'ระบบคลังสินค้า', startDate: '2026-01-01', ownerUserId: o.admin.id, code: 'ABC-WH' });
  const sameName = await call('POST', '/projects', { name: 'ระบบคลังสินค้า', startDate: '2026-01-01', ownerUserId: o.admin.id }, o.orgToken);
  assert.equal(sameName.body.code, 'PROJECT_NAME_TAKEN');
  const sameCode = await call('POST', '/projects', { name: 'Other', startDate: '2026-01-01', ownerUserId: o.admin.id, code: 'ABC-WH' }, o.orgToken);
  assert.equal(sameCode.body.code, 'PROJECT_CODE_TAKEN');
  const spaced = await o.project(o.orgToken, { name: 'ระบบ คลังสินค้า', startDate: '2026-01-01', ownerUserId: o.admin.id });
  await b.project(b.orgToken, { name: 'ระบบคลังสินค้า', startDate: '2026-01-01', ownerUserId: b.admin.id, code: 'ABC-WH' });
  const editToTaken = await call('PATCH', `/projects/${spaced.id}`, { code: 'ABC-WH' }, o.orgToken);
  assert.equal(editToTaken.body.code, 'PROJECT_CODE_TAKEN');
  assert.equal((await call('PATCH', `/projects/${first.id}`, { code: 'WH-2' }, o.orgToken)).status, 200);
  assert.equal((await o.details(first.id)).project.code, 'WH-2');
});

test('[REQ-004][AC-6] creator, owner and admin edit details; another executive and a manager cannot', async () => {
  const o = await org('p6');
  const x = await o.add('x', { executive: true });
  const y = await o.add('y');
  const other = await o.add('other', { executive: true });
  const pm = await o.add('pm');
  const p = await o.project(x.orgToken, { name: 'P', startDate: '2026-01-01', ownerUserId: y.id });
  assert.equal((await call('PUT', `/projects/${p.id}/positions`, { managers: [pm.id], seniors: [] }, o.orgToken)).status, 200);
  for (const t of [x.orgToken, y.orgToken, o.orgToken]) assert.equal((await call('PATCH', `/projects/${p.id}`, { description: 'd' + Math.random() }, t)).status, 200);
  for (const t of [other.orgToken, pm.orgToken]) assert.equal((await call('PATCH', `/projects/${p.id}`, { description: 'no' }, t)).status, 403);
});

test('[REQ-004][AC-7] one owner; many managers and seniors; positions need active members', async () => {
  const o = await org('p7');
  const a = await o.add('a');
  const b = await o.add('b');
  const p = await o.project(o.orgToken, { name: 'P', startDate: '2026-01-01', ownerUserId: a.id });
  assert.equal((await call('PUT', `/projects/${p.id}/owner`, { userId: b.id }, o.orgToken)).status, 200);
  const d = await o.details(p.id);
  assert.equal(d.project.owner.userId, b.id); // the owner was replaced, never two
  assert.equal((await call('PUT', `/projects/${p.id}/positions`, { managers: [a.id, b.id], seniors: [a.id, o.admin.id] }, o.orgToken)).status, 200);
  const after = (await o.details(p.id)).project;
  assert.equal(after.managers.length, 2);
  assert.equal(after.seniors.length, 2);
  const stranger = await signUp('p7-stranger');
  const bad = await call('PUT', `/projects/${p.id}/positions`, { managers: [stranger.id], seniors: [] }, o.orgToken);
  assert.equal(bad.body.code, 'POSITION_NOT_MEMBER');
});

test('[REQ-004][AC-8] every member sees all non-archived projects with positions', async () => {
  const o = await org('p8');
  const emp = await o.add('emp');
  await o.project(o.orgToken, { name: 'One', startDate: '2026-01-01', ownerUserId: o.admin.id });
  await o.project(o.orgToken, { name: 'Two', startDate: '2026-02-01', ownerUserId: emp.id });
  const list = (await call('GET', '/projects', undefined, emp.orgToken)).body.projects;
  assert.deepEqual(list.map((x: any) => x.name).sort(), ['One', 'Two']);
  assert.ok(list.every((x: any) => x.owner && x.status === 'IN_DEVELOPMENT'));
});

test('[REQ-004][AC-9] an inactive owner and manager leave their positions; a warning until a new owner is set', async () => {
  const o = await org('p9');
  const z = await o.add('z');
  const w = await o.add('w');
  const p = await o.project(o.orgToken, { name: 'P', startDate: '2026-01-01', ownerUserId: z.id });
  await call('PUT', `/projects/${p.id}/positions`, { managers: [z.id], seniors: [] }, o.orgToken);
  assert.equal((await call('POST', `/members/${z.id}/inactivate`, undefined, o.orgToken)).status, 200);
  // Hidden at once (design T2), before the event is delivered.
  let d = (await o.details(p.id)).project;
  assert.equal(d.ownerMissing, true);
  assert.equal(d.managers.length, 0);
  // Then the event removes the rows for good.
  while ((await events.dispatchOnce(quiet)) > 0);
  const stored = await withOrg(o.admin.id, o.orgId, async (tx) => ({
    project: await tx.project.findUniqueOrThrow({ where: { id: p.id } }),
    positions: await tx.projectPosition.count({ where: { projectId: p.id } }),
    left: await tx.projectHistory.count({ where: { projectId: p.id, action: 'LEFT_BY_INACTIVE' } }),
  }));
  assert.equal(stored.project.ownerUserId, null);
  assert.equal(stored.positions, 0);
  assert.equal(stored.left, 2);
  assert.equal((await call('PUT', `/projects/${p.id}/owner`, { userId: w.id }, o.orgToken)).status, 200);
  d = (await o.details(p.id)).project;
  assert.equal(d.ownerMissing, false);
});

test('[REQ-004][AC-10] a manager changes the status and the history records it; an employee cannot', async () => {
  const o = await org('p10');
  const pm = await o.add('pm');
  const emp = await o.add('emp');
  const p = await o.project(o.orgToken, { name: 'P', startDate: '2026-01-01', ownerUserId: o.admin.id });
  await call('PUT', `/projects/${p.id}/positions`, { managers: [pm.id], seniors: [] }, o.orgToken);
  const r = await call('POST', `/projects/${p.id}/status`, { action: 'HOLD' }, pm.orgToken);
  assert.deepEqual(r.body, { status: 'ON_HOLD' });
  const h = (await o.details(p.id)).history.find((x: any) => x.action === 'STATUS_CHANGED');
  assert.equal(h.actor.userId, pm.id);
  assert.deepEqual([h.details.from, h.details.to], ['IN_DEVELOPMENT', 'ON_HOLD']);
  assert.equal((await call('POST', `/projects/${p.id}/status`, { action: 'PUBLISH' }, emp.orgToken)).status, 403);
});

test('[REQ-004][AC-11][AC-17] Publish, Hold, Close from any status; Reopen returns a closed project to in development', async () => {
  const o = await org('p11');
  const p = await o.project(o.orgToken, { name: 'P', startDate: '2026-01-01', ownerUserId: o.admin.id });
  const step = async (action: string) => (await call('POST', `/projects/${p.id}/status`, { action }, o.orgToken)).body;
  assert.equal((await step('HOLD')).status, 'ON_HOLD');
  assert.equal((await step('PUBLISH')).status, 'ACTIVE');
  assert.equal((await step('REOPEN')).code, 'PROJECT_STATUS_NOT_ALLOWED');
  assert.equal((await step('CLOSE')).status, 'CLOSED');
  assert.equal((await step('REOPEN')).status, 'IN_DEVELOPMENT');
  const changes = (await o.details(p.id)).history.filter((x: any) => x.action === 'STATUS_CHANGED');
  assert.equal(changes.length, 4);
});

test('[REQ-004][AC-12] only closed projects are archived; archived ones move to the archive list and can be restored', async () => {
  const o = await org('p12');
  const p = await o.project(o.orgToken, { name: 'P', startDate: '2026-01-01', ownerUserId: o.admin.id });
  assert.equal((await call('POST', `/projects/${p.id}/archive`, undefined, o.orgToken)).body.code, 'PROJECT_NOT_CLOSED');
  await call('POST', `/projects/${p.id}/status`, { action: 'CLOSE' }, o.orgToken);
  assert.equal((await call('POST', `/projects/${p.id}/archive`, undefined, o.orgToken)).status, 200);
  assert.equal((await call('GET', '/projects', undefined, o.orgToken)).body.projects.length, 0);
  assert.equal((await call('GET', '/projects?archived=true', undefined, o.orgToken)).body.projects.length, 1);
  assert.equal((await call('POST', `/projects/${p.id}/status`, { action: 'PUBLISH' }, o.orgToken)).body.code, 'PROJECT_ARCHIVED'); // T6
  assert.equal((await call('POST', `/projects/${p.id}/restore`, undefined, o.orgToken)).status, 200);
  assert.equal((await call('GET', '/projects', undefined, o.orgToken)).body.projects.length, 1);
});

test('[REQ-004][AC-13] another organisation cannot read or change projects, also in the database', async () => {
  const a = await org('p13a');
  const b = await org('p13b');
  const p = await a.project(a.orgToken, { name: 'Secret', startDate: '2026-01-01', ownerUserId: a.admin.id });
  assert.equal((await call('GET', '/projects', undefined, b.orgToken)).body.projects.length, 0);
  assert.equal((await call('GET', `/projects/${p.id}`, undefined, b.orgToken)).status, 404);
  assert.equal((await call('PATCH', `/projects/${p.id}`, { name: 'Mine' }, b.orgToken)).status, 404);
  const seen = await withOrg(b.admin.id, b.orgId, async (tx) => ({
    projects: await tx.project.count({ where: { organizationId: a.orgId } }),
    history: await tx.projectHistory.count({ where: { organizationId: a.orgId } }),
  }));
  assert.deepEqual(seen, { projects: 0, history: 0 });
  await assert.rejects(
    withOrg(b.admin.id, b.orgId, (tx) =>
      tx.project.create({ data: { organizationId: a.orgId, code: 'X', name: 'X', startDate: new Date('2026-01-01'), createdBy: b.admin.id } }),
    ),
  );
});

test('[REQ-004][AC-14] generated codes restart after the organisation code changes; old codes stay', async () => {
  const o = await org('p14');
  const make = (name: string) => o.project(o.orgToken, { name, startDate: '2026-05-01', ownerUserId: o.admin.id });
  assert.equal((await make('A')).code, 'ABC-2026-0001');
  assert.equal((await make('B')).code, 'ABC-2026-0002');
  assert.equal((await make('C')).code, 'ABC-2026-0003');
  assert.equal((await call('PATCH', '/organization/code', { code: 'xyz' }, o.orgToken)).body.code, 'XYZ');
  assert.equal((await make('D')).code, 'XYZ-2026-0001');
  const codes = (await call('GET', '/projects', undefined, o.orgToken)).body.projects.map((x: any) => x.code).sort();
  assert.deepEqual(codes, ['ABC-2026-0001', 'ABC-2026-0002', 'ABC-2026-0003', 'XYZ-2026-0001']);
});

test('[REQ-004][AC-15] only admins change the organisation code; 3 to 5 letters', async () => {
  const o = await org('p15');
  const exec = await o.add('exec', { executive: true });
  assert.equal((await call('PATCH', '/organization/code', { code: 'NEW' }, exec.orgToken)).status, 403);
  const bad = await call('PATCH', '/organization/code', { code: 'AB' }, o.orgToken);
  assert.equal(bad.body.details.fields.code, 'INVALID_ORG_CODE');
});

test('[REQ-004][AC-16] the year in the generated code comes from the start date; a typed code is skipped', async () => {
  const o = await org('p16');
  await o.project(o.orgToken, { name: 'A', startDate: '2026-12-31', ownerUserId: o.admin.id });
  await o.project(o.orgToken, { name: 'Typed', startDate: '2027-01-01', ownerUserId: o.admin.id, code: 'ABC-2027-0001' });
  const p = await o.project(o.orgToken, { name: 'B', startDate: '2027-01-05', ownerUserId: o.admin.id });
  assert.equal(p.code, 'ABC-2027-0002');
  // Changing the start date keeps the code (BR-7).
  await call('PATCH', `/projects/${p.id}`, { startDate: '2028-01-01' }, o.orgToken);
  assert.equal((await o.details(p.id)).project.code, 'ABC-2027-0002');
});

test('[REQ-004] concurrency: many projects created at once get distinct generated codes', async () => {
  const o = await org('pc1');
  const results = await Promise.all(
    Array.from({ length: 6 }, (_, i) => call('POST', '/projects', { name: `P${i}`, startDate: '2026-01-01', ownerUserId: o.admin.id }, o.orgToken)),
  );
  assert.ok(results.every((r) => r.status === 201), JSON.stringify(results.map((r) => r.body)));
  const codes = new Set(results.map((r) => r.body.project.code));
  assert.equal(codes.size, 6);
});

test('[REQ-004] concurrency: the same name created twice at once leaves one project', async () => {
  const o = await org('pc2');
  const results = await Promise.all([1, 2].map(() => call('POST', '/projects', { name: 'Same', startDate: '2026-01-01', ownerUserId: o.admin.id }, o.orgToken)));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
});
