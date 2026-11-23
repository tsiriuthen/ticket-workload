// Integration tests against a migrated and seeded database (npm run test:db).
// They drive the real routes with server.inject, and check row-level security directly.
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

async function signUp(label: string) {
  const email = `${label}-${run}@example.com`;
  const res = await call('POST', '/accounts', { name: label, email, password: PASSWORD, phoneCountry: 'TH', phoneNumber: '0812345678', acceptedPolicy: true });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { email, token: res.body.token as string, id: res.body.user.id as string };
}

async function createOrg(token: string, name: string, packageCode = 'sample-small', code = 'TST') {
  return call('POST', '/organizations', { name, code, packageCode }, token);
}

test('[REQ-001][AC-6] signing up again with the same email is refused', async () => {
  const a = await signUp('dup');
  const res = await call('POST', '/accounts', { name: 'x', email: a.email.toUpperCase(), password: PASSWORD, phoneCountry: 'TH', phoneNumber: '0812345678', acceptedPolicy: true });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'EMAIL_ALREADY_REGISTERED');
});

test('[REQ-001][AC-11] an account with no organisation cannot reach organisation data', async () => {
  const a = await signUp('noorg');
  const mine = await call('GET', '/me/organizations', undefined, a.token);
  assert.deepEqual(mine.body.organizations, []);
  const sub = await call('GET', '/subscription', undefined, a.token);
  assert.equal(sub.status, 403);
  assert.equal(sub.body.code, 'NO_ORGANIZATION_CHOSEN');
});

test('[REQ-001][AC-12][AC-13] first organisation gets the trial, the second does not', async () => {
  const a = await signUp('trial');
  const first = await createOrg(a.token, `Trial One ${run}`);
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.equal(first.body.subscription.trialGranted, true);
  const days = (new Date(first.body.subscription.trialEndsAt).getTime() - Date.now()) / 86_400_000;
  assert.ok(days > 89.99 && days <= 90, `trial length ${days}`);
  assert.equal(first.body.subscription.packageEffectiveAt.toString(), first.body.subscription.trialEndsAt.toString());

  const second = await createOrg(a.token, `Trial Two ${run}`, 'sample-large');
  assert.equal(second.status, 201);
  assert.equal(second.body.subscription.trialGranted, false);
  assert.equal(second.body.subscription.trialEndsAt, null);
});

test('[REQ-001][AC-14] the same name and code pair is refused; another code, name or case is allowed; ends trimmed (S2)', async () => {
  const a = await signUp('names');
  assert.equal((await createOrg(a.token, `ABC Co ${run}`, 'sample-small', 'ABC')).status, 201);
  const dup = await createOrg(a.token, `ABC Co ${run}`, 'sample-small', 'ABC');
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, 'ORGANIZATION_NAME_CODE_TAKEN');
  assert.equal((await createOrg(a.token, `  ABC Co ${run}  `, 'sample-small', 'abc')).status, 409);
  assert.equal((await createOrg(a.token, `ABC Co ${run}`, 'sample-small', 'ABCD')).status, 201);
  assert.equal((await createOrg(a.token, `XYZ Co ${run}`, 'sample-small', 'ABC')).status, 201);
  assert.equal((await createOrg(a.token, `abc co ${run}`, 'sample-small', 'ABC')).status, 201);
  const trimmed = await createOrg(a.token, `  New Co ${run} `);
  assert.equal(trimmed.body.organization.name, `New Co ${run}`);
});

test('[REQ-001][AC-19] the organisation code is 3 to 5 English letters, stored in capitals', async () => {
  const a = await signUp('orgcode');
  for (const bad of ['ab1', 'AB', 'ABCDEF', '', 'ก ข ค']) {
    const r = await createOrg(a.token, `Code Co ${bad} ${run}`, 'sample-small', bad);
    assert.equal(r.status, 400, bad);
    assert.ok(['INVALID_ORG_CODE', 'REQUIRED'].includes(r.body.details.fields.code), bad);
  }
  const ok = await createOrg(a.token, `Code Co ${run}`, 'sample-small', 'abc');
  assert.equal(ok.status, 201);
  assert.equal(ok.body.organization.code, 'ABC');
});

test('[REQ-001][AC-10] a member of two organisations chooses one and switches without logging in again', async () => {
  const a = await signUp('switch');
  const orgA = await createOrg(a.token, `Switch A ${run}`);
  const orgB = await createOrg(a.token, `Switch B ${run}`);
  const login = await call('POST', '/session', { email: a.email, password: PASSWORD });
  assert.equal((await call('GET', '/subscription', undefined, login.body.token)).status, 403);

  const list = await call('GET', '/me/organizations', undefined, login.body.token);
  assert.equal(list.body.organizations.length, 2);

  const chooseA = await call('POST', '/session/organization', { organizationId: orgA.body.organization.id }, login.body.token);
  assert.equal(chooseA.status, 200);
  const seenA = await call('GET', `/organizations/${orgA.body.organization.id}`, undefined, chooseA.body.token);
  assert.equal(seenA.body.name, `Switch A ${run}`);
  // B is refused while A is chosen, even though the user belongs to B.
  assert.equal((await call('GET', `/organizations/${orgB.body.organization.id}`, undefined, chooseA.body.token)).status, 403);

  const switchB = await call('POST', '/session/organization', { organizationId: orgB.body.organization.id }, chooseA.body.token);
  assert.equal(switchB.status, 200);
  assert.equal((await call('GET', `/organizations/${orgB.body.organization.id}`, undefined, switchB.body.token)).status, 200);
});

test('[REQ-001][AC-15] row-level security hides another organisation, also from direct queries', async () => {
  const a = await signUp('isoa');
  const b = await signUp('isob');
  const orgA = (await createOrg(a.token, `Iso A ${run}`)).body;
  const orgB = (await createOrg(b.token, `Iso B ${run}`)).body;

  // Through the API: B's admin asks for A by id.
  assert.equal((await call('GET', `/organizations/${orgA.organization.id}`, undefined, orgB.token)).status, 403);
  // Choosing an organisation one does not belong to is refused.
  assert.equal((await call('POST', '/session/organization', { organizationId: orgA.organization.id }, b.token)).status, 403);

  // Directly in the database, bound to B: nothing of A is visible.
  const seen = await withOrg(b.id, orgB.organization.id, async (tx) => ({
    orgs: await tx.organization.findMany({ where: { id: orgA.organization.id } }),
    members: await tx.membership.findMany({ where: { organizationId: orgA.organization.id } }),
    subs: await tx.subscription.findMany({ where: { organizationId: orgA.organization.id } }),
  }));
  assert.deepEqual(seen, { orgs: [], members: [], subs: [] });

  // With no organisation bound at all, no organisation rows are visible.
  assert.equal(await prisma.organization.count({ where: { id: orgA.organization.id } }), 0);
  assert.equal(await prisma.subscription.count({ where: { organizationId: orgA.organization.id } }), 0);

  // Writing a row for A while bound to B is refused by the policy's WITH CHECK.
  await assert.rejects(
    withOrg(b.id, orgB.organization.id, (tx) => tx.membership.create({ data: { userId: b.id, organizationId: orgA.organization.id, role: 'ORG_ADMIN' } })),
  );
});

test('[REQ-001][AC-17] changing the package during the trial keeps the trial end', async () => {
  const a = await signUp('change');
  const org = (await createOrg(a.token, `Change ${run}`)).body;
  const before = await call('GET', '/subscription', undefined, org.token);
  const changed = await call('PUT', '/subscription/package', { packageCode: 'sample-large' }, org.token);
  assert.equal(changed.status, 200, JSON.stringify(changed.body));
  assert.equal(changed.body.packageCode, 'sample-large');
  assert.equal(String(changed.body.trialEndsAt), String(before.body.trialEndsAt));
  assert.equal(String(changed.body.packageEffectiveAt), String(before.body.packageEffectiveAt));
});

test('[REQ-001][AC-7] wrong email and wrong password give the same answer', async () => {
  const a = await signUp('generic');
  const wrongEmail = await call('POST', '/session', { email: `nobody-${run}@example.com`, password: PASSWORD });
  const wrongPassword = await call('POST', '/session', { email: a.email, password: 'Wrong123!' });
  assert.equal(wrongEmail.status, 401);
  assert.deepEqual(wrongEmail.body, wrongPassword.body);
  assert.equal(wrongPassword.body.code, 'LOGIN_FAILED');
});

test('[REQ-001][AC-8] five wrong passwords in a row lock the account, even against the right password', async () => {
  const a = await signUp('lock');
  for (let i = 0; i < 5; i++) await call('POST', '/session', { email: a.email, password: 'Wrong123!' });
  assert.equal((await call('POST', '/session', { email: a.email, password: PASSWORD })).status, 401);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: a.id } });
  const minutes = (user.lockedUntil!.getTime() - Date.now()) / 60_000;
  assert.ok(minutes > 4.9 && minutes <= 5, `locked for ${minutes} minutes`);
  // After the lock ends, the right password works again.
  await prisma.user.update({ where: { id: a.id }, data: { lockedUntil: new Date(Date.now() - 1000) } });
  assert.equal((await call('POST', '/session', { email: a.email, password: PASSWORD })).status, 200);
});

test('[REQ-001][AC-9] a successful login resets the count', async () => {
  const a = await signUp('reset');
  for (let i = 0; i < 4; i++) await call('POST', '/session', { email: a.email, password: 'Wrong123!' });
  assert.equal((await call('POST', '/session', { email: a.email, password: PASSWORD })).status, 200);
  for (let i = 0; i < 4; i++) await call('POST', '/session', { email: a.email, password: 'Wrong123!' });
  assert.equal((await call('POST', '/session', { email: a.email, password: PASSWORD })).status, 200);
});

test('[REQ-001] concurrency: two organisations created at once by one account get exactly one trial', async () => {
  const a = await signUp('race');
  const results = await Promise.all([createOrg(a.token, `Race 1 ${run}`), createOrg(a.token, `Race 2 ${run}`)]);
  assert.deepEqual(results.map((r) => r.status), [201, 201]);
  assert.equal(results.filter((r) => r.body.subscription.trialGranted).length, 1);
});

test('[REQ-001] concurrency: parallel wrong passwords still lock the account', async () => {
  const a = await signUp('parallel');
  await Promise.all(Array.from({ length: 5 }, () => call('POST', '/session', { email: a.email, password: 'Wrong123!' })));
  const user = await prisma.user.findUniqueOrThrow({ where: { id: a.id } });
  assert.ok(user.lockedUntil && user.lockedUntil.getTime() > Date.now(), 'account should be locked');
});

test('[REQ-001] concurrency: the same new name created twice at once gives one organisation', async () => {
  const a = await signUp('samename');
  const results = await Promise.all([createOrg(a.token, `Same ${run}`), createOrg(a.token, `Same ${run}`)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
});
