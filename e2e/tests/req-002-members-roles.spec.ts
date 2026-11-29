// REQ-002: invite members, roles and inactive members
// Plan: e2e/specs/req-002-members-roles.md · Spec change: openspec/changes/archive/2026-11-23-req-002-members-roles
// Every test is tagged with the requirement and the acceptance criterion it proves.
// Expected texts are the screen texts in web/src/app/core/messages.ts.
import { expect, test, type Page } from '@playwright/test';
import { api, backToMembers, logIn, openEdit, openPendingTab, pick, saveEdit, PASSWORD, unique, uniqueEmail, type Account, type Organization } from './helpers/api';

const LAST_ADMIN = 'ต้องมีแอดมินที่ Active อย่างน้อยหนึ่งคน';

/** A new admin with their own organisation. */
async function newOrg(label: string): Promise<{ admin: Account; org: Organization }> {
  const admin = await api.signUp(label);
  const org = await api.createOrg(admin, unique(`${label} Co`));
  return { admin, org };
}

/** Log in, choose the organisation and open Members. */
async function openMembers(page: Page, email: string, orgName: string) {
  await logIn(page, email);
  await expect(page).toHaveURL(/\/organizations\/choose$/);
  await page.getByTestId(`choose-${orgName}`).click();
  await expect(page).toHaveURL(/\/todo$/);
  await page.getByTestId('nav-members').click();
  await expect(page).toHaveURL(/\/members$/);
  await expect(page.getByTestId(`member-${email}`)).toBeVisible();
}

test.describe('REQ-002 invite members, roles and inactive members', { tag: '@REQ-002' }, () => {
  test('admin invites by email with the default employee role', { tag: '@AC-1' }, async ({ page }) => {
    const { admin, org } = await newOrg('r2ac1');
    const guest = uniqueEmail('r2ac1-guest');
    await openMembers(page, admin.email, org.name);

    await expect(page.getByText('ระบบไม่ส่งอีเมล')).toBeVisible();
    await page.getByTestId('invite-email').fill(guest);
    await page.getByTestId('invite-submit').click();

    const row = page.getByTestId(`pending-${guest}`);
    await expect(row).toBeVisible();
    await expect(row).toContainText('พนักงาน');
    await expect(row.getByTestId('role-admin')).toHaveCount(0);
    await expect(row.getByTestId('role-executive')).toHaveCount(0);
  });

  test('new user signs up with the invited email and accepts', { tag: '@AC-2' }, async ({ page }) => {
    const { org } = await newOrg('r2ac2');
    const email = uniqueEmail('r2ac2-new');
    await api.invite(org.token, email);

    await page.goto('/signup');
    await page.getByTestId('signup-name').fill('New Member');
    await page.getByTestId('signup-email').fill(email);
    await page.getByTestId('signup-password').fill(PASSWORD);
    await page.getByTestId('signup-phone').fill('0812345678');
    await page.getByTestId('signup-policy').check();
    await page.getByTestId('signup-submit').click();

    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByTestId(`invitation-${org.name}`).getByTestId('invitation-accept').click();
    await expect(page).toHaveURL(/\/organizations\/choose$/);
    await page.getByTestId(`choose-${org.name}`).click();
    await expect(page).toHaveURL(/\/todo$/);
  });

  test('existing user sees the invitation after logging in', { tag: '@AC-3' }, async ({ page }) => {
    const { org } = await newOrg('r2ac3');
    const user = await api.signUp('r2ac3-existing');
    await api.invite(org.token, user.email);

    await logIn(page, user.email);
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByTestId(`invitation-${org.name}`)).toBeVisible();
  });

  test('declined invitation gives no membership', { tag: '@AC-4' }, async ({ page }) => {
    const { org } = await newOrg('r2ac4');
    const user = await api.signUp('r2ac4-guest');
    await api.invite(org.token, user.email);

    await logIn(page, user.email);
    await page.getByTestId(`invitation-${org.name}`).getByTestId('invitation-decline').click();
    await expect(page.getByTestId(`invitation-${org.name}`)).toHaveCount(0);

    expect((await api.call('GET', '/invitations', undefined, org.token)).body.invitations).toEqual([]);
    expect((await api.call('GET', '/me/organizations', undefined, user.token)).body.organizations).toEqual([]);
  });

  test('invitation expires at 72 hours', { tag: '@AC-5' }, async ({ page }) => {
    // Accepting at 71 h and refusing at 72 h are proved by members.test.ts and the [AC-5] database test.
    const { admin, org } = await newOrg('r2ac5');
    const email = uniqueEmail('r2ac5-guest');
    const inv = await api.invite(org.token, email);
    expect(new Date(inv.expiresAt).getTime() - new Date(inv.createdAt).getTime()).toBe(72 * 60 * 60 * 1000);

    await openMembers(page, admin.email, org.name);
    await openPendingTab(page);
    await expect(page.getByTestId(`pending-${email}`)).toContainText('หมดอายุ');
  });

  test('admin or executive cancels a pending invitation', { tag: '@AC-6' }, async ({ page }) => {
    const { admin, org } = await newOrg('r2ac6');
    const user = await api.signUp('r2ac6-guest');
    await api.invite(org.token, user.email);

    await openMembers(page, admin.email, org.name);
    await openPendingTab(page);
    await page.getByTestId(`cancel-${user.email}`).click();
    await expect(page.getByTestId(`pending-${user.email}`)).toHaveCount(0);
    expect((await api.call('GET', '/me/invitations', undefined, user.token)).body.invitations).toEqual([]);
  });

  test('executive can invite; a plain employee cannot', { tag: '@AC-7' }, async ({ page }) => {
    const { org } = await newOrg('r2ac7');
    const exec = await api.addMember(org, 'r2ac7-exec', { executive: true });
    const emp = await api.addMember(org, 'r2ac7-emp');

    expect((await api.call('POST', '/invitations', { email: uniqueEmail('r2ac7-x') }, exec.orgToken)).status).toBe(201);
    const refused = await api.call('POST', '/invitations', { email: uniqueEmail('r2ac7-y') }, emp.orgToken);
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('MANAGER_REQUIRED');

    await openMembers(page, emp.email, org.name);
    await expect(page.getByTestId('invite-email')).toHaveCount(0);
  });

  test('inviting an active member is refused', { tag: '@AC-8' }, async ({ page }) => {
    const { admin, org } = await newOrg('r2ac8');
    const member = await api.addMember(org, 'r2ac8-member');
    await openMembers(page, admin.email, org.name);
    await page.getByTestId('invite-email').fill(member.email);
    await page.getByTestId('invite-submit').click();
    await expect(page.getByTestId('invite-error')).toHaveText('คนนี้เป็นสมาชิกขององค์กรอยู่แล้ว');
  });

  test('inviting an inactive member is refused with a hint to reactivate', { tag: '@AC-9' }, async ({ page }) => {
    const { admin, org } = await newOrg('r2ac9');
    const member = await api.addMember(org, 'r2ac9-member');
    await api.call('POST', `/members/${member.id}/inactivate`, undefined, org.token);

    await openMembers(page, admin.email, org.name);
    await page.getByTestId('invite-email').fill(member.email);
    await page.getByTestId('invite-submit').click();
    await expect(page.getByTestId('invite-error')).toHaveText('คนนี้เป็นสมาชิก Inactive ให้ทำให้กลับมา Active แทนการเชิญ');
  });

  test('re-inviting replaces the pending invitation', { tag: '@AC-10' }, async ({ page }) => {
    const { admin, org } = await newOrg('r2ac10');
    const email = uniqueEmail('r2ac10-guest');
    const first = await api.invite(org.token, email);

    await openMembers(page, admin.email, org.name);
    await page.getByTestId('invite-email').fill(email);
    await page.getByTestId('invite-executive').check();
    await page.getByTestId('invite-submit').click();

    const rows = page.locator('li[data-testid^="pending-"]');
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId(`pending-${email}`).getByTestId('role-executive')).toBeVisible();
    const list = (await api.call('GET', '/invitations', undefined, org.token)).body.invitations;
    expect(new Date(list[0].expiresAt).getTime()).toBeGreaterThan(new Date(first.expiresAt).getTime());
  });

  test('added role takes effect on the next organisation choice', { tag: '@AC-11' }, async ({ browser }) => {
    const { admin, org } = await newOrg('r2ac11');
    const other = await api.createOrg(admin, unique('r2ac11 Other'));
    const emp = await api.addMember(org, 'r2ac11-emp');
    // The employee also belongs to a second organisation, so they can switch away and back.
    const inv = await api.invite(other.token, emp.email);
    await api.call('POST', `/me/invitations/${inv.id}/accept`, undefined, emp.token);

    const empPage = await (await browser.newContext()).newPage();
    await openMembers(empPage, emp.email, org.name);
    await expect(empPage.getByTestId('invite-email')).toHaveCount(0);

    const adminPage = await (await browser.newContext()).newPage();
    await openMembers(adminPage, admin.email, org.name);
    await openEdit(adminPage, emp.email);
    await adminPage.getByTestId(`executive-${emp.email}`).check();
    await saveEdit(adminPage);
    await expect(adminPage.getByTestId('members-notice')).toContainText('เลือกองค์กรครั้งถัดไป');

    // Not yet: the token still carries the old roles.
    await empPage.reload();
    await expect(empPage.getByTestId(`member-${emp.email}`)).toBeVisible();
    await expect(empPage.getByTestId('invite-email')).toHaveCount(0);

    // After choosing the organisation again, the executive's rights apply.
    // Todo is the landing page (REQ-005 design T7); the status page heading names the current organisation.
    await pick(empPage, empPage.getByTestId('org-switcher'), other.name);
    await empPage.waitForURL(/\/todo$/); // the switch reloads the app on Todo
    await empPage.goto('/status');
    await expect(empPage.locator('h1')).toContainText(other.name);
    await pick(empPage, empPage.getByTestId('org-switcher'), org.name);
    await empPage.waitForURL(/\/todo$/);
    await empPage.goto('/status');
    await expect(empPage.locator('h1')).toContainText(org.name);
    await empPage.getByTestId('nav-members').click();
    await expect(empPage.getByTestId('invite-email')).toBeVisible();
  });

  test('executive can grant the admin role', { tag: '@AC-12' }, async () => {
    const { org } = await newOrg('r2ac12');
    const exec = await api.addMember(org, 'r2ac12-exec', { executive: true });
    const emp = await api.addMember(org, 'r2ac12-emp');
    const res = await api.call('PATCH', `/members/${emp.id}/roles`, { admin: true }, exec.orgToken);
    expect(res.status).toBe(200);
    expect(res.body.roles).toEqual({ admin: true, executive: false });
  });

  test('the last active admin cannot lose the role or be made inactive', { tag: '@AC-13' }, async ({ page }) => {
    const { admin, org } = await newOrg('r2ac13');
    const second = await api.addMember(org, 'r2ac13-second', { admin: true });
    await api.call('POST', `/members/${second.id}/inactivate`, undefined, org.token); // an inactive admin does not count

    await openMembers(page, admin.email, org.name);
    await openEdit(page, admin.email);
    await page.getByTestId(`admin-${admin.email}`).uncheck();
    await saveEdit(page);
    await expect(page.getByTestId('members-error')).toHaveText(LAST_ADMIN);
    await expect(page.getByTestId(`admin-${admin.email}`)).toBeChecked();

    await page.getByTestId(`inactivate-${admin.email}`).click();
    await expect(page.getByTestId('members-error')).toHaveText(LAST_ADMIN);
    await backToMembers(page); // REQ-007: editing is on the member page
    await expect(page.getByTestId(`status-${admin.email}`)).toHaveText('Active');
  });

  test('one of two active admins can lose the role', { tag: '@AC-14' }, async ({ page }) => {
    const { admin, org } = await newOrg('r2ac14');
    const second = await api.addMember(org, 'r2ac14-second', { admin: true });
    await openMembers(page, admin.email, org.name);
    await openEdit(page, second.email);
    await page.getByTestId(`admin-${second.email}`).uncheck();
    await saveEdit(page);
    await expect(page.getByTestId('members-notice')).toBeVisible();
    await expect(page.getByTestId('members-error')).toHaveCount(0);
    await backToMembers(page);
    await expect(page.getByTestId(`member-${second.email}`).getByTestId('role-admin')).toHaveCount(0);
  });

  test('the employee role cannot be removed', { tag: '@AC-15' }, async ({ page }) => {
    const { admin, org } = await newOrg('r2ac15');
    const emp = await api.addMember(org, 'r2ac15-emp');
    await openMembers(page, admin.email, org.name);
    await openEdit(page, emp.email);
    const box = page.getByTestId(`employee-${emp.email}`);
    await expect(box).toBeChecked();
    await expect(box).toBeDisabled();

    const res = await api.call('PATCH', `/members/${emp.id}/roles`, { employee: false }, org.token);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('EMPLOYEE_ROLE_REQUIRED');
  });

  test('inactive member stays listed and can do nothing', { tag: '@AC-16' }, async ({ browser }) => {
    const { admin, org } = await newOrg('r2ac16');
    const exec = await api.addMember(org, 'r2ac16-exec', { executive: true });

    const adminPage = await (await browser.newContext()).newPage();
    await openMembers(adminPage, admin.email, org.name);
    await openEdit(adminPage, exec.email);
    await adminPage.getByTestId(`inactivate-${exec.email}`).click();
    await expect(adminPage.getByTestId('member-status')).toHaveText('Inactive');
    await backToMembers(adminPage);
    await expect(adminPage.getByTestId(`status-${exec.email}`)).toHaveText('Inactive');

    const execPage = await (await browser.newContext()).newPage();
    await logIn(execPage, exec.email);
    await execPage.getByTestId(`choose-${org.name}`).click();
    await expect(execPage).toHaveURL(/\/inactive$/);
    await expect(execPage.getByTestId('inactive-notice')).toContainText('Inactive');
    await execPage.goto('/members');
    await expect(execPage).toHaveURL(/\/inactive$/);

    const token = await api.choose(exec, org.id);
    const refused = await api.call('POST', '/invitations', { email: uniqueEmail('r2ac16-x') }, token);
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('MEMBER_INACTIVE');
  });

  test('reactivated member gets the previous roles back', { tag: '@AC-17' }, async ({ page }) => {
    const { org } = await newOrg('r2ac17');
    const execA = await api.addMember(org, 'r2ac17-a', { executive: true });
    const execB = await api.addMember(org, 'r2ac17-b', { executive: true });
    await api.call('POST', `/members/${execA.id}/inactivate`, undefined, org.token);
    expect((await api.call('POST', `/members/${execA.id}/activate`, undefined, execB.orgToken)).status).toBe(200);

    await openMembers(page, execA.email, org.name);
    await expect(page.getByTestId(`status-${execA.email}`)).toHaveText('Active');
    await expect(page.getByTestId('invite-email')).toBeVisible();
  });

  test('every member sees name, roles, email, phone and status', { tag: '@AC-18' }, async ({ page }) => {
    const { admin, org } = await newOrg('r2ac18');
    const emp = await api.addMember(org, 'r2ac18-emp');
    await openMembers(page, emp.email, org.name);

    for (const email of [admin.email, emp.email]) {
      await expect(page.getByTestId(`status-${email}`)).toHaveText('Active');
      // Email and phone are one click away, on the member page (decision 0002, REQ-007 BR-12).
      await page.getByTestId(`view-${email}`).click();
      const details = page.getByTestId('member-detail');
      await expect(details.getByTestId('detail-email')).toHaveText(email);
      await expect(details.getByTestId('detail-phone')).toHaveText('+66812345678');
      await expect(page.locator('.page-head')).toContainText('พนักงาน');
      await backToMembers(page);
      await expect(details).toHaveCount(0);
    }
    await expect(page.getByTestId(`member-${admin.email}`).getByTestId('role-admin')).toBeVisible();
    await expect(page.getByTestId(`member-${admin.email}`)).toContainText('r2ac18');
  });

  test('members and invitations of another organisation cannot be read', { tag: '@AC-19' }, async () => {
    const a = await newOrg('r2ac19a');
    const b = await newOrg('r2ac19b');
    const invA = await api.invite(a.org.token, uniqueEmail('r2ac19-guest'));

    const members = (await api.call('GET', '/members', undefined, b.org.token)).body.members;
    expect(members.map((m: { userId: string }) => m.userId)).toEqual([b.admin.id]);
    expect((await api.call('GET', '/invitations', undefined, b.org.token)).body.invitations).toEqual([]);
    expect((await api.call('DELETE', `/invitations/${invA.id}`, undefined, b.org.token)).status).toBe(409);
    expect((await api.call('GET', '/invitations', undefined, a.org.token)).body.invitations).toHaveLength(1);
  });
});
