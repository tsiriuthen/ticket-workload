// REQ-003: OrgChart, team heads and working hours per day
// Plan: e2e/specs/req-003-org-chart.md · Spec change: openspec/changes/archive/2026-11-23-req-003-org-chart
// Every test is tagged with the requirement and the acceptance criterion it proves.
// Expected texts are the screen texts in web/src/app/core/messages.ts.
import { expect, test, type Page } from '@playwright/test';
import { api, backToMembers, logIn, openEdit, pick, saveEdit, unique, uniqueEmail, type Account, type Member, type Organization } from './helpers/api';

const NOT_EMPTY = 'ลบไม่ได้ ยังมีสมาชิกหรือทีมย่อยอยู่ ย้ายออกก่อน';
const ALREADY_HEAD = 'คนนี้เป็นหัวหน้าทีมอื่นอยู่แล้ว';
const HEAD_FIRST = 'คนนี้เป็นหัวหน้าทีม ต้องตั้งหัวหน้าคนใหม่ก่อน';
const BAD_HOURS = 'ชั่วโมงต่อวันต้องเป็นจำนวนเต็มตั้งแต่ 1 ถึง 24';
const EXECUTIVES = 'ผู้บริหาร (คนใดก็ได้)';
const CHECK_INPUT = 'กรุณาตรวจข้อมูลที่กรอก';
const HEAD_BADGE_NORTH = 'หัวหน้าทีม: Sales North';
const OUT_OF_TEAM = '— ไม่อยู่ทีมใด —';
const label = (name: string, a: Account) => `${name} (${a.email})`;

/** A new admin with their own organisation. */
async function newOrg(label: string): Promise<{ admin: Account; org: Organization }> {
  const admin = await api.signUp(label);
  const org = await api.createOrg(admin, unique(`${label} Co`));
  return { admin, org };
}

async function createTeam(token: string, name: string, headUserId: string, parentId: string | null = null): Promise<string> {
  const res = await api.call('POST', '/teams', { name, parentId, headUserId }, token);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.team.id;
}

async function placeMember(token: string, userId: string, teamId: string | null) {
  const res = await api.call('PUT', `/members/${userId}/team`, { teamId }, token);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

/** Sales (head Somchai) > Sales North (Somying), Sales South (Somsak). Labels double as display names. */
async function salesTree(label: string) {
  const { admin, org } = await newOrg(label);
  const somchai = await api.addMember(org, `${label}-somchai`);
  const somying = await api.addMember(org, `${label}-somying`);
  const somsak = await api.addMember(org, `${label}-somsak`);
  const sales = await createTeam(org.token, 'Sales', somchai.id);
  const north = await createTeam(org.token, 'Sales North', somying.id, sales);
  const south = await createTeam(org.token, 'Sales South', somsak.id, sales);
  return { admin, org, somchai, somying, somsak, sales, north, south };
}

/** Log in, choose the organisation and open a page from the nav. */
async function open(page: Page, email: string, orgName: string, nav: 'nav-chart' | 'nav-members') {
  await logIn(page, email);
  await expect(page).toHaveURL(/\/organizations\/choose$/);
  await page.getByTestId(`choose-${orgName}`).click();
  await expect(page).toHaveURL(/\/todo$/);
  await page.getByTestId(nav).click();
  await expect(page).toHaveURL(nav === 'nav-chart' ? /\/org-chart$/ : /\/members$/);
}

const team = (page: Page, name: string) => page.getByTestId(`team-${name}`);
const person = (page: Page, email: string) => page.getByTestId(`chart-member-${email}`);
const noTeam = (page: Page) => page.getByTestId('no-team');

test.describe('REQ-003 OrgChart, team heads and working hours per day', { tag: '@REQ-003' }, () => {
  test('admin creates a team and a sub-team, each with a head; an executive can too', { tag: '@AC-1' }, async ({ page }) => {
    const { admin, org } = await newOrg('r3ac1');
    const somchai = await api.addMember(org, 'r3ac1-somchai');
    const somying = await api.addMember(org, 'r3ac1-somying');
    const exec = await api.addMember(org, 'r3ac1-exec', { executive: true });
    await open(page, admin.email, org.name, 'nav-chart');

    await page.getByTestId('team-name').fill('Sales');
    await pick(page, page.getByTestId('team-head'), label('r3ac1-somchai', somchai));
    await page.getByTestId('team-create').click();
    await expect(team(page, 'Sales')).toBeVisible();

    await page.getByTestId('team-name').fill('Sales North');
    await pick(page, page.getByTestId('team-parent'), 'Sales');
    await pick(page, page.getByTestId('team-head'), label('r3ac1-somying', somying));
    await page.getByTestId('team-create').click();

    await expect(team(page, 'Sales').getByTestId('team-Sales North')).toBeVisible();
    await expect(page.getByTestId('team-head-Sales')).toHaveText('r3ac1-somchai');
    await expect(page.getByTestId('team-head-Sales North')).toHaveText('r3ac1-somying');

    const byExec = await api.call('POST', '/teams', { name: 'Ops', headUserId: exec.id }, exec.orgToken);
    expect(byExec.status).toBe(201);
  });

  test('an employee cannot create teams; a team needs a head', { tag: '@AC-2' }, async ({ page }) => {
    const { admin, org } = await newOrg('r3ac2');
    const emp = await api.addMember(org, 'r3ac2-emp');
    const refused = await api.call('POST', '/teams', { name: 'Sales', headUserId: emp.id }, emp.orgToken);
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('MANAGER_REQUIRED');
    expect((await api.call('POST', '/teams', { name: 'Sales' }, org.token)).status).toBe(400);

    await open(page, admin.email, org.name, 'nav-chart');
    await page.getByTestId('team-name').fill('Sales');
    await page.getByTestId('team-create').click();
    await expect(page.getByTestId('chart-error')).toHaveText(CHECK_INPUT);
    await expect(page.getByTestId('chart-empty')).toBeVisible();

    const empPage = await page.context().browser()!.newPage();
    await open(empPage, emp.email, org.name, 'nav-chart');
    await expect(empPage.getByTestId('chart-empty')).toBeVisible();
    await expect(empPage.getByTestId('team-create')).toHaveCount(0);
    await empPage.close();
  });

  test('a team with members or sub-teams cannot be deleted; an empty one can', { tag: '@AC-3' }, async ({ page }) => {
    const t = await salesTree('r3ac3');
    const staff = await api.addMember(t.org, 'r3ac3-staff');
    await placeMember(t.org.token, staff.id, t.north);
    await open(page, t.admin.email, t.org.name, 'nav-chart');

    await page.getByTestId('manage-Sales North').click();
    await page.getByTestId('delete-Sales North').click();
    await expect(page.getByTestId('chart-error')).toHaveText(NOT_EMPTY);

    await page.getByTestId('manage-Sales').click();
    await page.getByTestId('delete-Sales').click();
    await expect(page.getByTestId('chart-error')).toHaveText(NOT_EMPTY);

    await pick(page, page.getByTestId(`move-${staff.email}`), OUT_OF_TEAM);
    await expect(noTeam(page).getByTestId(`chart-member-${staff.email}`)).toBeVisible();
    await page.getByTestId('manage-Sales North').click();
    await page.getByTestId('delete-Sales North').click();
    await expect(page.getByTestId('chart-notice')).toBeVisible();
    await expect(team(page, 'Sales North')).toHaveCount(0);
    await expect(team(page, 'Sales South')).toBeVisible();
  });

  test('a new head from another team moves to the parent team automatically', { tag: '@AC-4' }, async ({ page }) => {
    const t = await salesTree('r3ac4');
    const somsri = await api.addMember(t.org, 'r3ac4-somsri');
    await placeMember(t.org.token, somsri.id, t.south);
    await open(page, t.admin.email, t.org.name, 'nav-chart');
    await expect(team(page, 'Sales South').getByTestId(`chart-member-${somsri.email}`)).toBeVisible();

    await page.getByTestId('manage-Sales North').click();
    await pick(page, page.getByTestId('head-Sales North'), label('r3ac4-somsri', somsri));

    await expect(page.getByTestId('team-head-Sales North')).toHaveText('r3ac4-somsri');
    await expect(page.getByTestId(`move-${somsri.email}`)).toHaveAttribute('data-value', t.sales);
    await expect(team(page, 'Sales South').getByTestId(`chart-member-${somsri.email}`)).toHaveCount(0);
  });

  test('a person can head only one team', { tag: '@AC-5' }, async ({ page }) => {
    const t = await salesTree('r3ac5');
    await open(page, t.admin.email, t.org.name, 'nav-chart');
    await page.getByTestId('manage-Sales South').click();
    await pick(page, page.getByTestId('head-Sales South'), label('r3ac5-somying', t.somying));
    await expect(page.getByTestId('chart-error')).toContainText(ALREADY_HEAD);
    await expect(page.getByTestId('team-head-Sales South')).toHaveText('r3ac5-somsak');
    await expect(page.getByTestId('team-head-Sales North')).toHaveText('r3ac5-somying');
  });

  test('changing the head keeps the old head as an ordinary member of the parent team', { tag: '@AC-6' }, async ({ page }) => {
    const t = await salesTree('r3ac6');
    const sompong = await api.addMember(t.org, 'r3ac6-sompong');
    await open(page, t.admin.email, t.org.name, 'nav-chart');
    await expect(person(page, t.somying.email)).toContainText(HEAD_BADGE_NORTH);

    await page.getByTestId('manage-Sales North').click();
    await pick(page, page.getByTestId('head-Sales North'), label('r3ac6-sompong', sompong));

    await expect(page.getByTestId('team-head-Sales North')).toHaveText('r3ac6-sompong');
    await expect(page.getByTestId(`move-${t.somying.email}`)).toHaveAttribute('data-value', t.sales);
    await expect(person(page, t.somying.email)).not.toContainText(HEAD_BADGE_NORTH);
  });

  test('the top-level head has no team and reports to the executives; a sub-team head reports to them', { tag: '@AC-7' }, async ({ page }) => {
    const t = await salesTree('r3ac7');
    await open(page, t.admin.email, t.org.name, 'nav-chart');
    await expect(noTeam(page).getByTestId(`chart-member-${t.somchai.email}`)).toBeVisible();
    await expect(page.getByTestId(`head-of-${t.somchai.email}`)).toHaveText(EXECUTIVES);
    await expect(page.getByTestId(`move-${t.somying.email}`)).toHaveAttribute('data-value', t.sales);
    await expect(page.getByTestId('team-head-Sales')).toHaveText('r3ac7-somchai');

    const chart = (await api.call('GET', '/org-chart', undefined, t.org.token)).body;
    const somying = chart.members.find((m: { userId: string }) => m.userId === t.somying.id);
    expect(somying.head).toEqual({ kind: 'USER', userId: t.somchai.id });
  });

  test('a head cannot be made inactive or moved before a new head is set', { tag: '@AC-8' }, async ({ page }) => {
    const t = await salesTree('r3ac8');
    const sompong = await api.addMember(t.org, 'r3ac8-sompong');
    await open(page, t.admin.email, t.org.name, 'nav-members');
    await openEdit(page, t.somying.email);
    await page.getByTestId(`inactivate-${t.somying.email}`).click();
    await expect(page.getByTestId('members-error')).toHaveText(HEAD_FIRST);
    await backToMembers(page); // REQ-007: editing is on the member page
    await expect(page.getByTestId(`status-${t.somying.email}`)).toHaveText('Active');

    await page.getByTestId('nav-chart').click();
    await pick(page, page.getByTestId(`move-${t.somying.email}`), 'Sales South');
    await expect(page.getByTestId('chart-error')).toHaveText(HEAD_FIRST);
    await expect(page.getByTestId(`move-${t.somying.email}`)).toHaveAttribute('data-value', t.sales);

    await page.getByTestId('manage-Sales North').click();
    await pick(page, page.getByTestId('head-Sales North'), label('r3ac8-sompong', sompong));
    await expect(page.getByTestId('team-head-Sales North')).toHaveText('r3ac8-sompong');
    await pick(page, page.getByTestId(`move-${t.somying.email}`), 'Sales South');
    await expect(team(page, 'Sales South').getByTestId(`chart-member-${t.somying.email}`)).toBeVisible();
  });

  test('a member without a team reports to the inviter until placed in a team', { tag: '@AC-9' }, async ({ page }) => {
    const t = await salesTree('r3ac9');
    const somsri = await api.addMember(t.org, 'r3ac9-somsri'); // invited by the admin
    await open(page, t.admin.email, t.org.name, 'nav-chart');
    await expect(noTeam(page).getByTestId(`chart-member-${somsri.email}`)).toBeVisible();
    await expect(page.getByTestId(`head-of-${somsri.email}`)).toHaveText('r3ac9');

    await pick(page, page.getByTestId(`move-${somsri.email}`), 'Sales North');
    await expect(team(page, 'Sales North').getByTestId(`chart-member-${somsri.email}`)).toBeVisible();
    await expect(page.getByTestId('team-head-Sales North')).toHaveText('r3ac9-somying');
  });

  test('moving a member to another team changes their head', { tag: '@AC-10' }, async ({ page }) => {
    const t = await salesTree('r3ac10');
    const somsri = await api.addMember(t.org, 'r3ac10-somsri');
    await placeMember(t.org.token, somsri.id, t.north);
    await open(page, t.admin.email, t.org.name, 'nav-chart');

    await pick(page, page.getByTestId(`move-${somsri.email}`), 'Sales South');
    await expect(team(page, 'Sales South').getByTestId(`chart-member-${somsri.email}`)).toBeVisible();
    await expect(team(page, 'Sales North').getByTestId(`chart-member-${somsri.email}`)).toHaveCount(0);

    const chart = (await api.call('GET', '/org-chart', undefined, t.org.token)).body;
    expect(chart.members.find((m: { userId: string }) => m.userId === somsri.id).head).toEqual({ kind: 'USER', userId: t.somsak.id });
  });

  test('a head invites into their own team with the employee role only, without approval', { tag: '@AC-11' }, async ({ page }) => {
    const t = await salesTree('r3ac11');
    await open(page, t.somying.email, t.org.name, 'nav-members');
    await expect(page.getByTestId('invite-head-hint')).toContainText('Sales North');
    await expect(page.getByTestId('invite-admin')).toHaveCount(0);
    await expect(page.getByTestId('invite-executive')).toHaveCount(0);

    const newcomer = await api.signUp('r3ac11-newcomer');
    await page.getByTestId('invite-email').fill(newcomer.email);
    await page.getByTestId('invite-submit').click();
    await expect(page.getByTestId('members-notice')).toBeVisible();

    const mine = await api.call('GET', '/me/invitations', undefined, newcomer.token);
    const accepted = await api.call('POST', `/me/invitations/${mine.body.invitations[0].id}/accept`, undefined, newcomer.token);
    expect(accepted.status).toBe(200);
    expect(accepted.body.roles).toEqual({ admin: false, executive: false });

    await page.getByTestId('nav-chart').click();
    await expect(team(page, 'Sales North').getByTestId(`chart-member-${newcomer.email}`)).toBeVisible();

    const withRole = await api.call('POST', '/invitations', { email: uniqueEmail('r3ac11-boss'), admin: true }, t.somying.orgToken);
    expect(withRole.status).toBe(403);
    expect(withRole.body.code).toBe('HEAD_INVITES_EMPLOYEE_ONLY');
  });

  test('an inactive member leaves the team; reactivated, they report to the reactivator', { tag: '@AC-12' }, async ({ page }) => {
    const t = await salesTree('r3ac12');
    const exec: Member = await api.addMember(t.org, 'r3ac12-exec', { executive: true });
    const somsri = await api.addMember(t.org, 'r3ac12-somsri');
    await placeMember(t.org.token, somsri.id, t.north);

    await open(page, t.admin.email, t.org.name, 'nav-members');
    await openEdit(page, somsri.email);
    await page.getByTestId(`inactivate-${somsri.email}`).click();
    await expect(page.getByTestId('member-status')).toHaveText('Inactive');
    await backToMembers(page);
    await expect(page.getByTestId(`status-${somsri.email}`)).toHaveText('Inactive');
    await expect(page.getByTestId(`team-${somsri.email}`)).toHaveText('');
    await page.getByTestId('nav-chart').click();
    await expect(team(page, 'Sales North')).toBeVisible();
    await expect(person(page, somsri.email)).toHaveCount(0);

    const execPage = await page.context().browser()!.newPage();
    await open(execPage, exec.email, t.org.name, 'nav-members');
    await openEdit(execPage, somsri.email);
    await execPage.getByTestId(`activate-${somsri.email}`).click();
    await expect(execPage.getByTestId('member-status')).toHaveText('Active');
    await backToMembers(execPage);
    await expect(execPage.getByTestId(`status-${somsri.email}`)).toHaveText('Active');
    await execPage.getByTestId('nav-chart').click();
    await expect(noTeam(execPage).getByTestId(`chart-member-${somsri.email}`)).toBeVisible();
    await expect(execPage.getByTestId(`head-of-${somsri.email}`)).toHaveText('r3ac12-exec');
    await execPage.close();
  });

  test('hours per day: 8 at joining, integers 1 to 24, set by admins and executives only', { tag: '@AC-13' }, async ({ page }) => {
    const { admin, org } = await newOrg('r3ac13');
    const somsri = await api.addMember(org, 'r3ac13-somsri');
    await open(page, admin.email, org.name, 'nav-members');
    await expect(page.getByTestId(`hours-text-${somsri.email}`)).toHaveText('8');

    await openEdit(page, somsri.email);
    const hours = page.getByTestId(`hours-${somsri.email}`);
    await expect(hours).toHaveValue('8');
    await hours.fill('6');
    await saveEdit(page);
    await expect(page.getByTestId('members-notice')).toBeVisible();
    await backToMembers(page);
    await expect(page.getByTestId(`hours-text-${somsri.email}`)).toHaveText('6');

    await openEdit(page, somsri.email);
    for (const bad of ['7.5', '0', '25']) {
      await hours.fill(bad);
      await saveEdit(page);
      await expect(page.getByTestId('members-error')).toHaveText(BAD_HOURS);
      await expect(hours).toHaveValue('6');
    }
    await backToMembers(page);

    const byEmployee = await api.call('PUT', `/members/${somsri.id}/hours`, { hoursPerDay: 4 }, somsri.orgToken);
    expect(byEmployee.status).toBe(403);
    const empPage = await page.context().browser()!.newPage();
    await open(empPage, somsri.email, org.name, 'nav-members');
    await expect(empPage.getByTestId(`hours-text-${somsri.email}`)).toHaveText('6');
    await expect(empPage.getByTestId(`edit-${somsri.email}`)).toHaveCount(0);
    await empPage.close();
  });

  test('every member sees the whole chart', { tag: '@AC-14' }, async ({ page }) => {
    const t = await salesTree('r3ac14');
    const staff = await api.addMember(t.org, 'r3ac14-staff');
    await placeMember(t.org.token, staff.id, t.south);
    await open(page, staff.email, t.org.name, 'nav-chart');

    for (const name of ['Sales', 'Sales North', 'Sales South']) await expect(team(page, name)).toBeVisible();
    await expect(page.getByTestId('team-head-Sales')).toHaveText('r3ac14-somchai');
    await expect(page.getByTestId('team-head-Sales North')).toHaveText('r3ac14-somying');
    await expect(page.getByTestId('team-head-Sales South')).toHaveText('r3ac14-somsak');
    for (const email of [t.admin.email, t.somchai.email, t.somying.email, t.somsak.email, staff.email]) {
      await expect(person(page, email)).toBeVisible();
    }
    await expect(page.locator('[data-testid^="manage-"]')).toHaveCount(0);
    await expect(page.locator('[data-testid^="move-"]')).toHaveCount(0);
  });

  test("another organisation cannot read or change the teams", { tag: '@AC-15' }, async () => {
    const a = await salesTree('r3ac15a');
    const b = await newOrg('r3ac15b');
    const chart = (await api.call('GET', '/org-chart', undefined, b.org.token)).body;
    expect(chart.teams).toEqual([]);
    expect(chart.members.map((m: { userId: string }) => m.userId)).toEqual([b.admin.id]);
    expect((await api.call('PUT', `/teams/${a.north}/head`, { userId: b.admin.id }, b.org.token)).status).toBe(404);
    expect((await api.call('DELETE', `/teams/${a.south}`, undefined, b.org.token)).status).toBe(404);
  });
});
