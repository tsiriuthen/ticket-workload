// REQ-003 integration tests against a migrated and seeded database (npm run test:db).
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

async function choose(token: string, orgId: string) {
  const res = await call('POST', '/session/organization', { organizationId: orgId }, token);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.token as string;
}

type Member = Awaited<ReturnType<typeof signUp>> & { orgToken: string };

/** An organisation with its admin, and helpers to add members and read the chart. */
async function org(label: string) {
  const admin = await signUp(label);
  const res = await call('POST', '/organizations', { name: `${label} Co ${run}`, code: 'TST', packageCode: 'sample-small' }, admin.token);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const orgId = res.body.organization.id as string;
  const orgToken = res.body.token as string;

  async function add(who: string, roles: { admin?: boolean; executive?: boolean } = {}, inviterToken = orgToken): Promise<Member> {
    const user = await signUp(`${label}-${who}`);
    const inv = await call('POST', '/invitations', { email: user.email, ...roles }, inviterToken);
    assert.equal(inv.status, 201, JSON.stringify(inv.body));
    const acc = await call('POST', `/me/invitations/${inv.body.invitation.id}/accept`, undefined, user.token);
    assert.equal(acc.status, 200, JSON.stringify(acc.body));
    return { ...user, orgToken: await choose(user.token, orgId) };
  }

  async function team(name: string, headUserId: string, parentId: string | null = null, token = orgToken): Promise<string> {
    const r = await call('POST', '/teams', { name, parentId, headUserId }, token);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return r.body.team.id as string;
  }

  async function chart(token = orgToken) {
    const r = await call('GET', '/org-chart', undefined, token);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const member = (userId: string) => r.body.members.find((m: any) => m.userId === userId);
    return { ...(r.body as any), member } as { teams: any[]; members: any[]; executives: string[]; member: typeof member };
  }

  const place = (userId: string, teamId: string | null, token = orgToken) => call('PUT', `/members/${userId}/team`, { teamId }, token);

  return { admin, orgId, orgToken, add, team, chart, place };
}

/** Sales (Somchai) > Sales North (Somying), Sales South (Somsak). */
async function salesTree(label: string) {
  const o = await org(label);
  const somchai = await o.add('somchai');
  const somying = await o.add('somying');
  const somsak = await o.add('somsak');
  const sales = await o.team('Sales', somchai.id);
  const north = await o.team('Sales North', somying.id, sales);
  const south = await o.team('Sales South', somsak.id, sales);
  return { ...o, somchai, somying, somsak, sales, north, south };
}

test('[REQ-003][AC-1] an admin or an executive creates a team and a sub-team, each with a head', async () => {
  const o = await org('ac1');
  const exec = await o.add('exec', { executive: true });
  const somchai = await o.add('somchai');
  const somying = await o.add('somying');
  const sales = await o.team('Sales', somchai.id);
  const north = await o.team('Sales North', somying.id, sales, exec.orgToken);
  const c = await o.chart();
  assert.deepEqual(
    c.teams.map((t: any) => [t.name, t.parentId, t.headUserId]),
    [
      ['Sales', null, somchai.id],
      ['Sales North', sales, somying.id],
    ],
  );
  assert.equal(c.member(somying.id).headsTeamId, north);
});

test('[REQ-003][AC-2] an employee cannot create a team, and a team needs a head', async () => {
  const o = await org('ac2');
  const emp = await o.add('emp');
  const r = await call('POST', '/teams', { name: 'Sales', headUserId: emp.id }, emp.orgToken);
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'MANAGER_REQUIRED');
  assert.equal((await call('POST', '/teams', { name: 'Sales' }, o.orgToken)).status, 400);
  assert.equal((await o.chart()).teams.length, 0);
});

test('[REQ-003][AC-3] a team with members or sub-teams cannot be deleted; an empty one can', async () => {
  const t = await salesTree('ac3');
  const staff = await t.add('staff');
  assert.equal((await t.place(staff.id, t.north)).status, 200);
  const withMember = await call('DELETE', `/teams/${t.north}`, undefined, t.orgToken);
  assert.equal(withMember.status, 409);
  assert.equal(withMember.body.code, 'TEAM_NOT_EMPTY');
  const withChildren = await call('DELETE', `/teams/${t.sales}`, undefined, t.orgToken);
  assert.equal(withChildren.status, 409);
  assert.equal(withChildren.body.code, 'TEAM_NOT_EMPTY');
  assert.equal((await t.place(staff.id, null)).status, 200);
  assert.equal((await call('DELETE', `/teams/${t.north}`, undefined, t.orgToken)).status, 200);
  assert.deepEqual((await t.chart()).teams.map((x: any) => x.name), ['Sales', 'Sales South']);
  assert.equal((await t.chart()).member(t.somying.id).teamId, t.sales); // the former head stays in the parent team
});

test('[REQ-003][AC-4] a new head from another team moves to the parent team automatically', async () => {
  const t = await salesTree('ac4');
  const sompong = await t.add('sompong');
  const staff = await t.add('staff');
  await t.place(sompong.id, t.south);
  await t.place(staff.id, t.north);
  assert.equal((await call('PUT', `/teams/${t.north}/head`, { userId: sompong.id }, t.orgToken)).status, 200);
  const c = await t.chart();
  assert.equal(c.member(sompong.id).teamId, t.sales);
  assert.deepEqual(c.member(staff.id).head, { kind: 'USER', userId: sompong.id });
});

test('[REQ-003][AC-5] a person can head only one team', async () => {
  const t = await salesTree('ac5');
  const again = await call('PUT', `/teams/${t.south}/head`, { userId: t.somying.id }, t.orgToken);
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'ALREADY_HEADS_A_TEAM');
  const newTeam = await call('POST', '/teams', { name: 'Other', headUserId: t.somying.id }, t.orgToken);
  assert.equal(newTeam.status, 409);
  assert.equal(newTeam.body.code, 'ALREADY_HEADS_A_TEAM');
});

test('[REQ-003][AC-6] changing the head keeps the old head as an ordinary member of the parent team', async () => {
  const t = await salesTree('ac6');
  const sompong = await t.add('sompong');
  assert.equal((await call('PUT', `/teams/${t.north}/head`, { userId: sompong.id }, t.orgToken)).status, 200);
  const c = await t.chart();
  assert.equal(c.teams.find((x: any) => x.id === t.north).headUserId, sompong.id);
  assert.equal(c.member(t.somying.id).teamId, t.sales);
  assert.equal(c.member(t.somying.id).headsTeamId, null);
});

test('[REQ-003][AC-7] the top-level head has no team and reports to the executives; a sub-team head reports to them', async () => {
  const t = await salesTree('ac7');
  const exec = await t.add('exec', { executive: true });
  const c = await t.chart();
  assert.equal(c.member(t.somchai.id).teamId, null);
  assert.deepEqual(c.member(t.somchai.id).head, { kind: 'EXECUTIVES' });
  assert.deepEqual(c.executives, [exec.id]);
  assert.deepEqual(c.member(t.somying.id).head, { kind: 'USER', userId: t.somchai.id });
});

test('[REQ-003][AC-8] a head cannot be made inactive or moved before a new head is set', async () => {
  const t = await salesTree('ac8');
  const inactive = await call('POST', `/members/${t.somying.id}/inactivate`, undefined, t.orgToken);
  assert.equal(inactive.status, 409);
  assert.equal(inactive.body.code, 'HEAD_MUST_BE_REPLACED');
  const moved = await t.place(t.somying.id, t.south);
  assert.equal(moved.status, 409);
  assert.equal(moved.body.code, 'HEAD_MUST_BE_REPLACED');
  const sompong = await t.add('sompong');
  await call('PUT', `/teams/${t.north}/head`, { userId: sompong.id }, t.orgToken);
  assert.equal((await t.place(t.somying.id, t.south)).status, 200);
  assert.equal((await call('POST', `/members/${t.somying.id}/inactivate`, undefined, t.orgToken)).status, 200);
});

test('[REQ-003][AC-9] a member without a team reports to the inviter until placed in a team', async () => {
  const t = await salesTree('ac9');
  const somsri = await t.add('somsri');
  let c = await t.chart();
  assert.equal(c.member(somsri.id).teamId, null);
  assert.deepEqual(c.member(somsri.id).head, { kind: 'USER', userId: t.admin.id });
  await t.place(somsri.id, t.north);
  c = await t.chart();
  assert.deepEqual(c.member(somsri.id).head, { kind: 'USER', userId: t.somying.id });
});

test('[REQ-003][AC-10] moving a member to another team changes their head', async () => {
  const t = await salesTree('ac10');
  const somsri = await t.add('somsri');
  await t.place(somsri.id, t.north);
  assert.equal((await t.place(somsri.id, t.south)).status, 200);
  const c = await t.chart();
  assert.equal(c.member(somsri.id).teamId, t.south);
  assert.deepEqual(c.member(somsri.id).head, { kind: 'USER', userId: t.somsak.id });
});

test('[REQ-003][AC-11] a head invites into their own team with the employee role only, without approval', async () => {
  const t = await salesTree('ac11');
  const newcomer = await t.add('newcomer', {}, t.somying.orgToken);
  const c = await t.chart();
  assert.equal(c.member(newcomer.id).teamId, t.north);
  assert.deepEqual(c.member(newcomer.id).roles, { employee: true, admin: false, executive: false });
  for (const roles of [{ admin: true }, { executive: true }]) {
    const r = await call('POST', '/invitations', { email: emailFor('ac11-boss'), ...roles }, t.somying.orgToken);
    assert.equal(r.status, 403);
    assert.equal(r.body.code, 'HEAD_INVITES_EMPLOYEE_ONLY');
  }
  const plain = await call('POST', '/invitations', { email: emailFor('ac11-other') }, newcomer.orgToken);
  assert.equal(plain.status, 403);
  assert.equal(plain.body.code, 'MANAGER_REQUIRED');
});

test('[REQ-003][AC-12] an inactive member leaves the team; reactivated, they have no team and report to the reactivator', async () => {
  const t = await salesTree('ac12');
  const exec = await t.add('exec', { executive: true });
  const somsri = await t.add('somsri');
  await t.place(somsri.id, t.north);
  assert.equal((await call('POST', `/members/${somsri.id}/inactivate`, undefined, t.orgToken)).status, 200);
  const stored = await withOrg(t.admin.id, t.orgId, (tx) =>
    tx.membership.findUniqueOrThrow({ where: { userId_organizationId: { userId: somsri.id, organizationId: t.orgId } } }),
  );
  assert.equal(stored.teamId, null);
  assert.equal((await t.chart()).member(somsri.id), undefined); // only active members are on the chart
  assert.equal((await call('POST', `/members/${somsri.id}/activate`, undefined, exec.orgToken)).status, 200);
  const c = await t.chart();
  assert.equal(c.member(somsri.id).teamId, null);
  assert.deepEqual(c.member(somsri.id).head, { kind: 'USER', userId: exec.id });
});

test('[REQ-003][AC-13] hours per day: 8 at joining, integers 1 to 24, set by admins and executives only', async () => {
  const o = await org('ac13');
  const somsri = await o.add('somsri');
  const hours = async () => (await call('GET', '/members', undefined, o.orgToken)).body.members.find((m: any) => m.userId === somsri.id).hoursPerDay;
  assert.equal(await hours(), 8);
  assert.equal((await call('PUT', `/members/${somsri.id}/hours`, { hoursPerDay: 6 }, o.orgToken)).status, 200);
  assert.equal(await hours(), 6);
  for (const bad of [7.5, 0, 25, '8']) {
    const r = await call('PUT', `/members/${somsri.id}/hours`, { hoursPerDay: bad }, o.orgToken);
    assert.equal(r.status, 400, String(bad));
    assert.equal(r.body.code, 'INVALID_HOURS');
  }
  assert.equal((await call('PUT', `/members/${somsri.id}/hours`, { hoursPerDay: 4 }, somsri.orgToken)).status, 403);
  assert.equal(await hours(), 6);
  // The database refuses out-of-range values too.
  await assert.rejects(
    withOrg(o.admin.id, o.orgId, (tx) => tx.membership.updateMany({ where: { userId: somsri.id, organizationId: o.orgId }, data: { hoursPerDay: 25 } })),
  );
});

test('[REQ-003][AC-14] an ordinary employee sees the whole chart', async () => {
  const t = await salesTree('ac14');
  const staff = await t.add('staff');
  await t.place(staff.id, t.south);
  const c = await t.chart(staff.orgToken);
  assert.deepEqual(c.teams.map((x: any) => x.name), ['Sales', 'Sales North', 'Sales South']);
  assert.equal(c.members.length, 5); // admin, three heads, staff
  assert.equal(c.member(t.somying.id).name, 'ac14-somying');
});

test('[REQ-003][AC-15] another organisation cannot read or change the teams, also in the database', async () => {
  const a = await salesTree('ac15a');
  const b = await org('ac15b');
  const bChart = await b.chart();
  assert.equal(bChart.teams.length, 0);
  assert.deepEqual(bChart.members.map((m: any) => m.userId), [b.admin.id]);
  assert.equal((await call('PUT', `/teams/${a.north}/head`, { userId: b.admin.id }, b.orgToken)).status, 404);
  assert.equal((await call('DELETE', `/teams/${a.south}`, undefined, b.orgToken)).status, 404);
  const seen = await withOrg(b.admin.id, b.orgId, (tx) => tx.team.count({ where: { organizationId: a.orgId } }));
  assert.equal(seen, 0);
  await assert.rejects(
    withOrg(b.admin.id, b.orgId, (tx) => tx.team.create({ data: { organizationId: a.orgId, name: 'Sneaky', headUserId: b.admin.id } })),
  );
});

test('[REQ-003] concurrency: two moves that would form a cycle; exactly one wins', async () => {
  const o = await org('race1');
  const x = await o.add('x');
  const y = await o.add('y');
  const teamX = await o.team('X', x.id);
  const teamY = await o.team('Y', y.id);
  const results = await Promise.all([
    call('PATCH', `/teams/${teamX}`, { parentId: teamY }, o.orgToken),
    call('PATCH', `/teams/${teamY}`, { parentId: teamX }, o.orgToken),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const parents = (await o.chart()).teams.map((t: any) => t.parentId);
  assert.equal(parents.filter((p: any) => p === null).length, 1);
});

test('[REQ-003] concurrency: the same person made head of two teams at once; exactly one wins', async () => {
  const t = await salesTree('race2');
  const sompong = await t.add('sompong');
  const results = await Promise.all([
    call('PUT', `/teams/${t.north}/head`, { userId: sompong.id }, t.orgToken),
    call('PUT', `/teams/${t.south}/head`, { userId: sompong.id }, t.orgToken),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const headed = (await t.chart()).teams.filter((x: any) => x.headUserId === sompong.id);
  assert.equal(headed.length, 1);
});

test('[REQ-003] moving a team moves its head to the new parent, or to no team at the top level (S1)', async () => {
  const t = await salesTree('s1');
  assert.equal((await call('PATCH', `/teams/${t.north}`, { parentId: t.south }, t.orgToken)).status, 200);
  assert.equal((await t.chart()).member(t.somying.id).teamId, t.south);
  assert.equal((await call('PATCH', `/teams/${t.north}`, { parentId: null, name: 'North' }, t.orgToken)).status, 200);
  const c = await t.chart();
  assert.equal(c.member(t.somying.id).teamId, null);
  assert.deepEqual(c.member(t.somying.id).head, { kind: 'EXECUTIVES' });
  assert.equal(c.teams.find((x: any) => x.id === t.north).name, 'North');
  const cycle = await call('PATCH', `/teams/${t.sales}`, { parentId: t.south }, t.orgToken);
  assert.equal(cycle.status, 409);
  assert.equal(cycle.body.code, 'TEAM_CYCLE');
});
