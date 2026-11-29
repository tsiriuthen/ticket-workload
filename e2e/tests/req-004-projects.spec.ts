// REQ-004: projects, positions and the organisation code
// Plan: e2e/specs/req-004-projects.md · Spec change: openspec/changes/archive/2026-11-23-req-004-projects
// Every test is tagged with the requirement and the acceptance criterion it proves.
// Written during delivery and run at the final verification before release (CLAUDE.md G4).
// Expected texts are the screen texts in web/src/app/core/messages.ts.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { api, logIn, openEdit, pick, unique, type Account, type Organization } from './helpers/api';

const NAME_TAKEN = 'ชื่อโปรเจกต์นี้มีในองค์กรแล้ว';
const CODE_TAKEN = 'รหัสโปรเจกต์นี้มีในองค์กรแล้ว';
const OWNER_MISSING = 'ยังไม่มี Project Owner';
const IN_DEV = 'กำลังพัฒนา';

async function newOrg(label: string, code = 'ABC'): Promise<{ admin: Account; org: Organization }> {
  const admin = await api.signUp(label);
  const org = await api.createOrg(admin, unique(`${label} Co`), 'sample-small', code);
  return { admin, org };
}

async function createProject(token: string, body: Record<string, unknown>) {
  const res = await api.call('POST', '/projects', body, token);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.project as { id: string; code: string; name: string };
}

/** Log in, choose the organisation and open Projects. */
async function openProjects(page: Page, email: string, orgName: string) {
  await logIn(page, email);
  await expect(page).toHaveURL(/\/organizations\/choose$/);
  await page.getByTestId(`choose-${orgName}`).click();
  await expect(page).toHaveURL(/\/todo$/);
  await page.getByTestId('nav-projects').click();
  await expect(page).toHaveURL(/\/projects$/);
}

async function openProject(page: Page, code: string) {
  await page.getByTestId(`open-${code}`).click();
  await expect(page.getByTestId('detail-code')).toHaveText(code);
}

/** Picks several people in one multi-select: its list stays open between picks, so it is opened once. */
async function pickMany(page: Page, select: Locator, labels: string[]) {
  await select.click();
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await page.getByRole('option', { name: new RegExp(`^\\s*${escaped}$`) }).click();
  }
  await page.keyboard.press('Escape');
}

/** A project row in the tab that is shown; PrimeNG keeps the other tab's rows in the page, hidden. */
const listed = (page: Page, code: string) => page.getByRole('tabpanel').getByTestId(`project-${code}`);

test.describe('REQ-004 projects, positions and the organisation code', { tag: '@REQ-004' }, () => {
  test('executive creates a project; it starts in development with a generated code', { tag: '@AC-1' }, async ({ page }) => {
    const { org } = await newOrg('r4ac1');
    const exec = await api.addMember(org, 'r4ac1-exec', { executive: true });
    const owner = await api.addMember(org, 'r4ac1-owner');
    await openProjects(page, exec.email, org.name);
    await page.getByTestId('project-new').click();
    await page.getByTestId('project-name').fill('ระบบคลังสินค้า');
    await page.getByTestId('project-start').fill('2026-03-01');
    await pick(page, page.getByTestId('project-owner'), `r4ac1-owner (${owner.email})`);
    await page.getByTestId('project-create').click();
    const row = page.getByTestId('project-ABC-2026-0001');
    await expect(row).toContainText('ระบบคลังสินค้า');
    await expect(page.getByTestId('status-ABC-2026-0001')).toHaveText(IN_DEV);
    await expect(row).toContainText('r4ac1-owner');
  });

  test('an admin can create a project; an employee cannot', { tag: '@AC-2' }, async ({ page }) => {
    const { admin, org } = await newOrg('r4ac2');
    const emp = await api.addMember(org, 'r4ac2-emp');
    await createProject(org.token, { name: 'By admin', startDate: '2026-01-01', ownerUserId: admin.id });
    const refused = await api.call('POST', '/projects', { name: 'By employee', startDate: '2026-01-01', ownerUserId: emp.id }, emp.orgToken);
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('PROJECT_FORBIDDEN');
    await openProjects(page, emp.email, org.name);
    await expect(page.getByTestId('project-new')).toHaveCount(0);
  });

  test('name, start date and owner are required', { tag: '@AC-3' }, async ({ page }) => {
    const { admin, org } = await newOrg('r4ac3');
    await openProjects(page, admin.email, org.name);
    await page.getByTestId('project-new').click();
    await page.getByTestId('project-create').click();
    await expect(page.getByTestId('error-project-name')).toHaveText('กรุณากรอกช่องนี้');
    await expect(page.getByTestId('error-project-start')).toHaveText('กรุณากรอกช่องนี้');
    await expect(page.getByTestId('error-project-owner')).toHaveText('กรุณากรอกช่องนี้');
  });

  test('name and code are unique within the organisation', { tag: '@AC-4' }, async ({ page }) => {
    const { admin, org } = await newOrg('r4ac4');
    const b = await newOrg('r4ac4b');
    await createProject(org.token, { name: 'ระบบคลังสินค้า', startDate: '2026-01-01', ownerUserId: admin.id, code: 'ABC-WH' });
    await openProjects(page, admin.email, org.name);
    const tryCreate = async (name: string, code = '') => {
      await page.getByTestId('project-new').click();
      await page.getByTestId('project-name').fill(name);
      await page.getByTestId('project-start').fill('2026-02-01');
      await pick(page, page.getByTestId('project-owner'), `r4ac4 (${admin.email})`);
      if (code) await page.getByTestId('project-code').fill(code);
      await page.getByTestId('project-create').click();
    };
    await tryCreate('ระบบคลังสินค้า');
    await expect(page.getByTestId('project-error')).toHaveText(NAME_TAKEN);
    await page.keyboard.press('Escape');
    await tryCreate('Other', 'ABC-WH');
    await expect(page.getByTestId('project-error')).toHaveText(CODE_TAKEN);
    await page.keyboard.press('Escape');
    await tryCreate('ระบบ คลังสินค้า');
    await expect(page.getByTestId('project-ABC-2026-0001')).toContainText('ระบบ คลังสินค้า');
    await createProject(b.org.token, { name: 'ระบบคลังสินค้า', startDate: '2026-01-01', ownerUserId: b.admin.id, code: 'ABC-WH' });
  });

  test('the project code can be changed to an unused value', { tag: '@AC-5' }, async ({ page }) => {
    const { admin, org } = await newOrg('r4ac5');
    const p = await createProject(org.token, { name: 'P', startDate: '2026-01-01', ownerUserId: admin.id });
    await openProjects(page, admin.email, org.name);
    await openProject(page, p.code);
    await page.getByTestId('detail-edit').click();
    await page.getByTestId('edit-code').fill('WH-2');
    await page.getByTestId('edit-save').click();
    await expect(page.getByTestId('detail-code')).toHaveText('WH-2');
  });

  test('creator, owner and admin edit details; another executive and a manager cannot', { tag: '@AC-6' }, async ({ page }) => {
    const { org } = await newOrg('r4ac6');
    const x = await api.addMember(org, 'r4ac6-x', { executive: true });
    const y = await api.addMember(org, 'r4ac6-y');
    const other = await api.addMember(org, 'r4ac6-other', { executive: true });
    const pm = await api.addMember(org, 'r4ac6-pm');
    const p = await createProject(x.orgToken, { name: 'P', startDate: '2026-01-01', ownerUserId: y.id });
    await api.call('PUT', `/projects/${p.id}/positions`, { managers: [pm.id], seniors: [] }, org.token);
    for (const token of [x.orgToken, y.orgToken, org.token]) {
      expect((await api.call('PATCH', `/projects/${p.id}`, { description: `d-${Math.random()}` }, token)).status).toBe(200);
    }
    for (const token of [other.orgToken, pm.orgToken]) {
      expect((await api.call('PATCH', `/projects/${p.id}`, { description: 'no' }, token)).status).toBe(403);
    }
    await openProjects(page, other.email, org.name);
    await openProject(page, p.code);
    await expect(page.getByTestId('detail-edit')).toHaveCount(0);
  });

  test('one owner; many managers and seniors', { tag: '@AC-7' }, async ({ page }) => {
    const { admin, org } = await newOrg('r4ac7');
    const a = await api.addMember(org, 'r4ac7-a');
    const b = await api.addMember(org, 'r4ac7-b');
    const p = await createProject(org.token, { name: 'P', startDate: '2026-01-01', ownerUserId: admin.id });
    await openProjects(page, admin.email, org.name);
    await openProject(page, p.code);
    await page.getByTestId('detail-edit-positions').click();
    await pick(page, page.getByTestId('positions-owner'), `r4ac7-a (${a.email})`);
    await pickMany(page, page.getByTestId('positions-managers'), [`r4ac7-a (${a.email})`, `r4ac7-b (${b.email})`]);
    await pickMany(page, page.getByTestId('positions-seniors'), [`r4ac7-b (${b.email})`, `r4ac7 (${admin.email})`]);
    await page.getByTestId('positions-save').click();
    await expect(page.getByTestId('detail-owner')).toHaveText('r4ac7-a');
    await expect(page.getByTestId('detail-managers')).toHaveText('r4ac7-a, r4ac7-b');
    await expect(page.getByTestId('detail-seniors')).toContainText('r4ac7-b');
  });

  test('every member sees all non-archived projects', { tag: '@AC-8' }, async ({ page }) => {
    const { admin, org } = await newOrg('r4ac8');
    const emp = await api.addMember(org, 'r4ac8-emp');
    const one = await createProject(org.token, { name: 'One', startDate: '2026-01-01', ownerUserId: admin.id });
    const two = await createProject(org.token, { name: 'Two', startDate: '2026-02-01', ownerUserId: emp.id });
    await openProjects(page, emp.email, org.name);
    for (const p of [one, two]) await expect(page.getByTestId(`project-${p.code}`)).toContainText(p.name);
  });

  test('an inactive owner is removed and the project shows a warning until a new owner is set', { tag: '@AC-9' }, async ({ page }) => {
    const { admin, org } = await newOrg('r4ac9');
    const z = await api.addMember(org, 'r4ac9-z');
    const w = await api.addMember(org, 'r4ac9-w');
    const p = await createProject(org.token, { name: 'P', startDate: '2026-01-01', ownerUserId: z.id });
    await logIn(page, admin.email);
    await page.getByTestId(`choose-${org.name}`).click();
    await page.getByTestId('nav-members').click();
    await openEdit(page, z.email);
    await page.getByTestId(`inactivate-${z.email}`).click();
    await page.getByTestId('nav-projects').click();
    await expect(page.getByTestId(`owner-missing-${p.code}`)).toHaveText(OWNER_MISSING);
    await openProject(page, p.code);
    await expect(page.getByTestId('detail-owner-missing')).toContainText(OWNER_MISSING);
    await page.getByTestId('detail-edit-positions').click();
    await pick(page, page.getByTestId('positions-owner'), `r4ac9-w (${w.email})`);
    await page.getByTestId('positions-save').click();
    await expect(page.getByTestId('detail-owner-missing')).toHaveCount(0);
  });

  test('a manager changes the status and the history records it; an employee cannot', { tag: '@AC-10' }, async ({ page, browser }) => {
    const { admin, org } = await newOrg('r4ac10');
    const pm = await api.addMember(org, 'r4ac10-pm');
    const emp = await api.addMember(org, 'r4ac10-emp');
    const p = await createProject(org.token, { name: 'P', startDate: '2026-01-01', ownerUserId: admin.id });
    await api.call('PUT', `/projects/${p.id}/positions`, { managers: [pm.id], seniors: [] }, org.token);
    await openProjects(page, pm.email, org.name);
    await openProject(page, p.code);
    await page.getByTestId('action-HOLD').click();
    await expect(page.getByTestId('detail-status')).toHaveText('พักไว้');
    await expect(page.getByTestId('detail-history')).toContainText('เปลี่ยนสถานะ: กำลังพัฒนา → พักไว้');
    const empPage = await (await browser.newContext()).newPage();
    await openProjects(empPage, emp.email, org.name);
    await openProject(empPage, p.code);
    await expect(empPage.getByTestId('status-actions')).toHaveCount(0);
  });

  test('reopening a closed project sets it in development', { tag: '@AC-11' }, async ({ page }) => {
    const { admin, org } = await newOrg('r4ac11');
    const p = await createProject(org.token, { name: 'P', startDate: '2026-01-01', ownerUserId: admin.id });
    await api.call('POST', `/projects/${p.id}/status`, { action: 'CLOSE' }, org.token);
    await openProjects(page, admin.email, org.name);
    await openProject(page, p.code);
    await page.getByTestId('action-REOPEN').click();
    await expect(page.getByTestId('detail-status')).toHaveText(IN_DEV);
  });

  test('only closed projects can be archived; archived projects move to the archive list and can be restored', { tag: '@AC-12' }, async ({ page }) => {
    const { admin, org } = await newOrg('r4ac12');
    const p = await createProject(org.token, { name: 'P', startDate: '2026-01-01', ownerUserId: admin.id });
    await openProjects(page, admin.email, org.name);
    await openProject(page, p.code);
    await expect(page.getByTestId('action-ARCHIVE')).toHaveCount(0);
    await page.getByTestId('action-CLOSE').click();
    await page.getByTestId('action-ARCHIVE').click();
    await expect(page.getByTestId('detail-archived')).toBeVisible();
    await page.getByTestId('projects-back').click();
    await expect(listed(page, p.code)).toHaveCount(0);
    await page.getByTestId('tab-archive').click();
    await expect(listed(page, p.code)).toBeVisible();
    await openProject(page, p.code);
    await page.getByTestId('action-RESTORE').click();
    await page.getByTestId('projects-back').click();
    await expect(page.getByTestId(`project-${p.code}`)).toBeVisible();
  });

  test("another organisation's projects cannot be read", { tag: '@AC-13' }, async () => {
    const a = await newOrg('r4ac13a');
    const b = await newOrg('r4ac13b');
    const p = await createProject(a.org.token, { name: 'Secret', startDate: '2026-01-01', ownerUserId: a.admin.id });
    expect((await api.call('GET', `/projects/${p.id}`, undefined, b.org.token)).status).toBe(404);
    expect((await api.call('PATCH', `/projects/${p.id}`, { name: 'Mine' }, b.org.token)).status).toBe(404);
    expect((await api.call('GET', '/projects', undefined, b.org.token)).body.projects).toEqual([]);
  });

  test('generated codes restart after the organisation code changes; old codes stay', { tag: '@AC-14' }, async ({ page }) => {
    const { admin, org } = await newOrg('r4ac14');
    const first = await createProject(org.token, { name: 'A', startDate: '2026-05-01', ownerUserId: admin.id });
    const second = await createProject(org.token, { name: 'B', startDate: '2026-05-01', ownerUserId: admin.id });
    expect([first.code, second.code]).toEqual(['ABC-2026-0001', 'ABC-2026-0002']);
    await logIn(page, admin.email);
    await page.getByTestId(`choose-${org.name}`).click();
    await page.getByTestId('nav-org-settings').click();
    await page.getByTestId('settings-code').fill('xyz');
    await page.getByTestId('settings-save').click();
    await expect(page.getByTestId('settings-saved')).toBeVisible();
    const third = await createProject(org.token, { name: 'C', startDate: '2026-05-01', ownerUserId: admin.id });
    expect(third.code).toBe('XYZ-2026-0001');
    await page.getByTestId('nav-projects').click();
    for (const code of ['ABC-2026-0001', 'ABC-2026-0002', 'XYZ-2026-0001']) await expect(page.getByTestId(`project-${code}`)).toBeVisible();
  });

  test('the organisation code is 3 to 5 English letters, stored in capitals', { tag: '@AC-15' }, async ({ page }) => {
    const { admin, org } = await newOrg('r4ac15');
    await logIn(page, admin.email);
    await page.getByTestId(`choose-${org.name}`).click();
    await page.getByTestId('nav-org-settings').click();
    await page.getByTestId('settings-code').fill('AB');
    await page.getByTestId('settings-save').click();
    await expect(page.getByTestId('settings-error')).toHaveText('รหัสองค์กรต้องเป็นตัวอักษรภาษาอังกฤษ 3–5 ตัว');
    await page.getByTestId('settings-code').fill('xyz');
    await page.getByTestId('settings-save').click();
    await expect(page.getByTestId('settings-code')).toHaveValue('XYZ');
  });

  test('the year in the generated code comes from the start date', { tag: '@AC-16' }, async () => {
    const { admin, org } = await newOrg('r4ac16');
    await createProject(org.token, { name: 'A', startDate: '2026-12-31', ownerUserId: admin.id });
    const p = await createProject(org.token, { name: 'B', startDate: '2027-01-05', ownerUserId: admin.id });
    expect(p.code).toBe('ABC-2027-0001');
  });

  test('Publish, Hold, Close and Reopen move between statuses', { tag: '@AC-17' }, async ({ page }) => {
    const { admin, org } = await newOrg('r4ac17');
    const pm = await api.addMember(org, 'r4ac17-pm');
    const p = await createProject(org.token, { name: 'P', startDate: '2026-01-01', ownerUserId: admin.id });
    await api.call('PUT', `/projects/${p.id}/positions`, { managers: [pm.id], seniors: [] }, org.token);
    await api.call('POST', `/projects/${p.id}/status`, { action: 'HOLD' }, org.token);
    await openProjects(page, pm.email, org.name);
    await openProject(page, p.code);
    await page.getByTestId('action-PUBLISH').click();
    await expect(page.getByTestId('detail-status')).toHaveText('กำลังใช้งาน');
    await page.getByTestId('action-CLOSE').click();
    await expect(page.getByTestId('detail-status')).toHaveText('ปิดแล้ว');
    await page.getByTestId('action-REOPEN').click();
    await expect(page.getByTestId('detail-status')).toHaveText(IN_DEV);
    await expect(page.getByTestId('detail-history').locator('li')).toHaveCount(6); // created, positions, hold, publish, close, reopen (spec: Project history records position changes)
  });
});
