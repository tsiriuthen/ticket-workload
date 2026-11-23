// REQ-002 integration tests against a migrated and seeded database (npm run test:db).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Server } from '@hapi/hapi';
import { createServer } from '../server.ts';
import { prisma, withOrg } from '../shared/db.ts';

let server: Server;
const run = randomUUID().slice(0, 8);
const PASSWORD = 'Abcd123!';

before(async () => {
  ({ server } = await createServer({ port: 0, jwtSecret: 'db-test-secret-0123456789abcdef-0123', jwtTtlSeconds: 600, outboxPollMs: 1000, logLevel: 'silent' }));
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

/** An admin with their own new organisation; returns the organisation token. */
async function orgWithAdmin(label: string) {
  const admin = await signUp(label);
  const res = await call('POST', '/organizations', { name: `${label} Co ${run}`, code: 'TST', packageCode: 'sample-small' }, admin.token);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { admin, orgId: res.body.organization.id as string, orgToken: res.body.token as string };
}

/** Invite, accept, then choose the organisation: returns the member's organisation token. */
async function addMember(orgToken: string, orgId: string, label: string, roles: { admin?: boolean; executive?: boolean } = {}) {
  const user = await signUp(label);
  const inv = await call('POST', '/invitations', { email: user.email, ...roles }, orgToken);
  assert.equal(inv.status, 201, JSON.stringify(inv.body));
  const acc = await call('POST', `/me/invitations/${inv.body.invitation.id}/accept`, undefined, user.token);
  assert.equal(acc.status, 200, JSON.stringify(acc.body));
  return { ...user, orgToken: await choose(user.token, orgId) };
}

async function choose(token: string, orgId: string) {
  const res = await call('POST', '/session/organization', { organizationId: orgId }, token);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.token as string;
}

test('[REQ-002][AC-1] admin invites with the default employee role; it is listed as pending', async () => {
  const { orgToken } = await orgWithAdmin('ac1');
  const inv = await call('POST', '/invitations', { email: emailFor('ac1-guest') }, orgToken);
  assert.equal(inv.status, 201);
  assert.deepEqual(inv.body.invitation.roles, { admin: false, executive: false });
  const list = await call('GET', '/invitations', undefined, orgToken);
  assert.deepEqual(list.body.invitations.map((i: any) => i.email), [emailFor('ac1-guest')]);
});

test('[REQ-002][AC-2] a new user who signs up with the invited email sees it, accepts, and can choose the organisation', async () => {
  const { orgId, orgToken } = await orgWithAdmin('ac2');
  await call('POST', '/invitations', { email: emailFor('ac2-new') }, orgToken);
  const user = await signUp('ac2-new');
  const mine = await call('GET', '/me/invitations', undefined, user.token);
  assert.equal(mine.body.invitations.length, 1);
  assert.equal(mine.body.invitations[0].organizationId, orgId);
  assert.equal((await call('POST', `/me/invitations/${mine.body.invitations[0].id}/accept`, undefined, user.token)).status, 200);
  const orgs = await call('GET', '/me/organizations', undefined, user.token);
  assert.deepEqual(orgs.body.organizations.map((o: any) => [o.organizationId, o.roles, o.status]), [[orgId, { admin: false, executive: false }, 'ACTIVE']]);
});

test('[REQ-002][AC-3] an existing user sees an invitation sent after they signed up', async () => {
  const { orgToken } = await orgWithAdmin('ac3');
  const user = await signUp('ac3-existing');
  await call('POST', '/invitations', { email: user.email.toUpperCase() }, orgToken);
  const login = await call('POST', '/session', { email: user.email, password: PASSWORD });
  assert.equal((await call('GET', '/me/invitations', undefined, login.body.token)).body.invitations.length, 1);
});

test('[REQ-002][AC-4] a declined invitation disappears for both sides and gives no membership', async () => {
  const { orgToken } = await orgWithAdmin('ac4');
  const user = await signUp('ac4-guest');
  const inv = await call('POST', '/invitations', { email: user.email }, orgToken);
  assert.equal((await call('POST', `/me/invitations/${inv.body.invitation.id}/decline`, undefined, user.token)).status, 200);
  assert.equal((await call('GET', '/me/invitations', undefined, user.token)).body.invitations.length, 0);
  assert.equal((await call('GET', '/invitations', undefined, orgToken)).body.invitations.length, 0);
  assert.equal((await call('GET', '/me/organizations', undefined, user.token)).body.organizations.length, 0);
});

test('[REQ-002][AC-5] an invitation can be accepted at 71 hours and not at 72 hours', async () => {
  const { admin, orgId, orgToken } = await orgWithAdmin('ac5');
  const userA = await signUp('ac5-a');
  const userB = await signUp('ac5-b');
  const invA = (await call('POST', '/invitations', { email: userA.email }, orgToken)).body.invitation;
  const invB = (await call('POST', '/invitations', { email: userB.email }, orgToken)).body.invitation;
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);
  await withOrg(admin.id, orgId, async (tx) => {
    await tx.invitation.update({ where: { id: invA.id }, data: { createdAt: hoursAgo(71), expiresAt: new Date(hoursAgo(71).getTime() + 72 * 3_600_000) } });
    await tx.invitation.update({ where: { id: invB.id }, data: { createdAt: hoursAgo(72), expiresAt: new Date(hoursAgo(72).getTime() + 72 * 3_600_000) } });
  });
  assert.equal((await call('POST', `/me/invitations/${invA.id}/accept`, undefined, userA.token)).status, 200);
  const expired = await call('POST', `/me/invitations/${invB.id}/accept`, undefined, userB.token);
  assert.equal(expired.status, 409);
  assert.equal(expired.body.code, 'INVITATION_EXPIRED');
  assert.equal((await call('GET', '/me/invitations', undefined, userB.token)).body.invitations.length, 0);
});

test('[REQ-002][AC-6] an admin or an executive cancels a pending invitation', async () => {
  const { orgId, orgToken } = await orgWithAdmin('ac6');
  const exec = await addMember(orgToken, orgId, 'ac6-exec', { executive: true });
  const guest = await signUp('ac6-guest');
  const inv = await call('POST', '/invitations', { email: guest.email }, orgToken);
  assert.equal((await call('DELETE', `/invitations/${inv.body.invitation.id}`, undefined, exec.orgToken)).status, 200);
  assert.equal((await call('GET', '/me/invitations', undefined, guest.token)).body.invitations.length, 0);
});

test('[REQ-002][AC-7] an executive can invite; a plain employee cannot', async () => {
  const { orgId, orgToken } = await orgWithAdmin('ac7');
  const exec = await addMember(orgToken, orgId, 'ac7-exec', { executive: true });
  const emp = await addMember(orgToken, orgId, 'ac7-emp');
  assert.equal((await call('POST', '/invitations', { email: emailFor('ac7-x') }, exec.orgToken)).status, 201);
  const refused = await call('POST', '/invitations', { email: emailFor('ac7-y') }, emp.orgToken);
  assert.equal(refused.status, 403);
  assert.equal(refused.body.code, 'MANAGER_REQUIRED');
});

test('[REQ-002][AC-8][AC-9] inviting an active member or an inactive member is refused', async () => {
  const { orgId, orgToken } = await orgWithAdmin('ac8');
  const member = await addMember(orgToken, orgId, 'ac8-member');
  const active = await call('POST', '/invitations', { email: member.email }, orgToken);
  assert.equal(active.body.code, 'ALREADY_MEMBER');
  await call('POST', `/members/${member.id}/inactivate`, undefined, orgToken);
  const inactive = await call('POST', '/invitations', { email: member.email }, orgToken);
  assert.equal(inactive.body.code, 'MEMBER_INACTIVE_REACTIVATE');
});

test('[REQ-002][AC-10] re-inviting replaces the pending invitation with the new roles and a new 72 hours', async () => {
  const { orgToken } = await orgWithAdmin('ac10');
  const first = (await call('POST', '/invitations', { email: emailFor('ac10-g') }, orgToken)).body.invitation;
  await new Promise((r) => setTimeout(r, 20));
  const second = (await call('POST', '/invitations', { email: emailFor('ac10-g'), executive: true }, orgToken)).body.invitation;
  const list = (await call('GET', '/invitations', undefined, orgToken)).body.invitations;
  assert.deepEqual(list.map((i: any) => i.id), [second.id]);
  assert.deepEqual(second.roles, { admin: false, executive: true });
  assert.ok(new Date(second.expiresAt) > new Date(first.expiresAt));
});

test('[REQ-002][AC-11] an added role takes effect on the next organisation choice', async () => {
  const { orgId, orgToken } = await orgWithAdmin('ac11');
  const emp = await addMember(orgToken, orgId, 'ac11-emp');
  assert.equal((await call('PATCH', `/members/${emp.id}/roles`, { executive: true }, orgToken)).status, 200);
  // The old token still carries the old roles.
  assert.equal((await call('POST', '/invitations', { email: emailFor('ac11-x') }, emp.orgToken)).status, 403);
  const fresh = await choose(emp.token, orgId);
  assert.equal((await call('POST', '/invitations', { email: emailFor('ac11-x') }, fresh)).status, 201);
  const me = (await call('GET', '/members', undefined, fresh)).body.members.find((m: any) => m.userId === emp.id);
  assert.deepEqual(me.roles, { employee: true, admin: false, executive: true });
});

test('[REQ-002][AC-12] an executive can grant the admin role', async () => {
  const { orgId, orgToken } = await orgWithAdmin('ac12');
  const exec = await addMember(orgToken, orgId, 'ac12-exec', { executive: true });
  const emp = await addMember(orgToken, orgId, 'ac12-emp');
  const res = await call('PATCH', `/members/${emp.id}/roles`, { admin: true }, exec.orgToken);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.roles, { admin: true, executive: false });
});

test('[REQ-002][AC-13] the last active admin cannot lose the role or be made inactive, even with an inactive admin', async () => {
  const { admin, orgId, orgToken } = await orgWithAdmin('ac13');
  const second = await addMember(orgToken, orgId, 'ac13-second', { admin: true });
  assert.equal((await call('POST', `/members/${second.id}/inactivate`, undefined, orgToken)).status, 200);
  const demote = await call('PATCH', `/members/${admin.id}/roles`, { admin: false }, orgToken);
  assert.equal(demote.status, 409);
  assert.equal(demote.body.code, 'LAST_ACTIVE_ADMIN');
  assert.equal((await call('POST', `/members/${admin.id}/inactivate`, undefined, orgToken)).body.code, 'LAST_ACTIVE_ADMIN');
});

test('[REQ-002][AC-14] one of two active admins can lose the role', async () => {
  const { admin, orgId, orgToken } = await orgWithAdmin('ac14');
  await addMember(orgToken, orgId, 'ac14-second', { admin: true });
  assert.equal((await call('PATCH', `/members/${admin.id}/roles`, { admin: false }, orgToken)).status, 200);
});

test('[REQ-002][AC-15] the employee role cannot be removed', async () => {
  const { orgId, orgToken } = await orgWithAdmin('ac15');
  const emp = await addMember(orgToken, orgId, 'ac15-emp');
  const res = await call('PATCH', `/members/${emp.id}/roles`, { employee: false }, orgToken);
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'EMPLOYEE_ROLE_REQUIRED');
});

test('[REQ-002][AC-16] an inactive member stays listed and can do nothing', async () => {
  const { orgId, orgToken } = await orgWithAdmin('ac16');
  const exec = await addMember(orgToken, orgId, 'ac16-exec', { executive: true });
  assert.equal((await call('POST', `/members/${exec.id}/inactivate`, undefined, orgToken)).status, 200);
  const listed = (await call('GET', '/members', undefined, orgToken)).body.members.find((m: any) => m.userId === exec.id);
  assert.equal(listed.status, 'INACTIVE');
  const token = await choose(exec.token, orgId);
  for (const [method, url, body] of [
    ['POST', '/invitations', { email: emailFor('ac16-x') }],
    ['GET', '/members', undefined],
    ['GET', '/subscription', undefined],
    ['GET', `/organizations/${orgId}`, undefined],
  ] as const) {
    const res = await call(method, url, body, token);
    assert.equal(res.status, 403, `${method} ${url}`);
    assert.equal(res.body.code, 'MEMBER_INACTIVE', `${method} ${url}`);
  }
  // S1: the one thing they can read is their own membership.
  const own = await call('GET', '/me/membership', undefined, token);
  assert.equal(own.body.status, 'INACTIVE');
});

test('[REQ-002][AC-17] a reactivated member gets the previous roles back on the next choice', async () => {
  const { orgId, orgToken } = await orgWithAdmin('ac17');
  const execA = await addMember(orgToken, orgId, 'ac17-a', { executive: true });
  const execB = await addMember(orgToken, orgId, 'ac17-b', { executive: true });
  await call('POST', `/members/${execA.id}/inactivate`, undefined, orgToken);
  assert.equal((await call('POST', `/members/${execA.id}/activate`, undefined, execB.orgToken)).status, 200);
  const fresh = await choose(execA.token, orgId);
  assert.equal((await call('POST', '/invitations', { email: emailFor('ac17-x') }, fresh)).status, 201);
});

test('[REQ-002][AC-18] every member sees name, roles, email, phone and status', async () => {
  const { orgId, orgToken } = await orgWithAdmin('ac18');
  const emp = await addMember(orgToken, orgId, 'ac18-emp');
  const list = (await call('GET', '/members', undefined, emp.orgToken)).body.members;
  assert.equal(list.length, 2);
  for (const m of list) {
    for (const key of ['name', 'email', 'phone', 'roles', 'status']) assert.ok(m[key] !== undefined && m[key] !== '', `${key} missing`);
  }
  assert.equal(list[0].phone, '+66812345678');
});

test('[REQ-002][AC-19] members and invitations of another organisation cannot be read, also in the database', async () => {
  const a = await orgWithAdmin('ac19a');
  const b = await orgWithAdmin('ac19b');
  const invA = (await call('POST', '/invitations', { email: emailFor('ac19-guest') }, a.orgToken)).body.invitation;

  // Through the API, B only ever sees B.
  const bMembers = (await call('GET', '/members', undefined, b.orgToken)).body.members;
  assert.deepEqual(bMembers.map((m: any) => m.userId), [b.admin.id]);
  assert.equal((await call('GET', '/invitations', undefined, b.orgToken)).body.invitations.length, 0);
  assert.equal((await call('DELETE', `/invitations/${invA.id}`, undefined, b.orgToken)).status, 409);

  // In the database, bound to B: nothing of A.
  const seen = await withOrg(b.admin.id, b.orgId, async (tx) => ({
    invitations: await tx.invitation.count({ where: { organizationId: a.orgId } }),
    members: await tx.membership.count({ where: { organizationId: a.orgId } }),
  }));
  assert.deepEqual(seen, { invitations: 0, members: 0 });

  // Someone else's email cannot answer the invitation.
  const stranger = await signUp('ac19-stranger');
  assert.equal((await call('POST', `/me/invitations/${invA.id}/accept`, undefined, stranger.token)).status, 409);
  assert.equal((await call('GET', '/me/invitations', undefined, stranger.token)).body.invitations.length, 0);
});

test('[REQ-002] concurrency: two admins removing each other leaves one admin', async () => {
  const { admin, orgId, orgToken } = await orgWithAdmin('race1');
  const second = await addMember(orgToken, orgId, 'race1-second', { admin: true });
  const results = await Promise.all([
    call('PATCH', `/members/${second.id}/roles`, { admin: false }, orgToken),
    call('PATCH', `/members/${admin.id}/roles`, { admin: false }, second.orgToken),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const admins = (await call('GET', '/members', undefined, orgToken)).body.members.filter((m: any) => m.roles.admin);
  assert.equal(admins.length, 1);
});

test('[REQ-002] concurrency: the same email invited twice at once leaves one pending invitation', async () => {
  const { orgToken } = await orgWithAdmin('race2');
  const results = await Promise.all([
    call('POST', '/invitations', { email: emailFor('race2-g') }, orgToken),
    call('POST', '/invitations', { email: emailFor('race2-g') }, orgToken),
  ]);
  assert.deepEqual(results.map((r) => r.status), [201, 201]);
  assert.equal((await call('GET', '/invitations', undefined, orgToken)).body.invitations.length, 1);
});

test('[REQ-002] concurrency: accept and cancel at the same time; exactly one wins', async () => {
  const { orgId, orgToken } = await orgWithAdmin('race3');
  const guest = await signUp('race3-guest');
  const inv = (await call('POST', '/invitations', { email: guest.email }, orgToken)).body.invitation;
  const [accept, cancel] = await Promise.all([
    call('POST', `/me/invitations/${inv.id}/accept`, undefined, guest.token),
    call('DELETE', `/invitations/${inv.id}`, undefined, orgToken),
  ]);
  assert.deepEqual([accept.status, cancel.status].sort(), [200, 409]);
  const isMember = (await call('GET', '/me/organizations', undefined, guest.token)).body.organizations.some((o: any) => o.organizationId === orgId);
  assert.equal(isMember, accept.status === 200);
});
