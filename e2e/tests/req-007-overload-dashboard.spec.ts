// REQ-007: workload, overload warnings, dashboards and the member page
// Plan: e2e/specs/req-007-overload-dashboard.md · Spec change: openspec/changes/archive/2026-11-24-req-007-overload-dashboard
// Every test is tagged with the requirement and the acceptance criterion it proves.
// Written during delivery and run at the final verification before release (CLAUDE.md G4).
// Expected texts are the screen texts in web/src/app/core/messages.ts.
import { expect, test, type Page } from '@playwright/test';
import { api, openEdit, saveEdit, type Member } from './helpers/api';
import { enter, openTask, openTaskPage, setup, step, ticketId, type Setup } from './helpers/tasks';

const T = { over: 'งานล้น', near: 'ใกล้ล้น', room: 'รับเพิ่มได้', overEstimate: 'เกินเวลาประเมิน' };

type Step = 'WAITING_START' | 'IN_PROGRESS' | 'SUBMITTED' | 'RECHECK' | 'DONE';

/** A Ticket for `assignee` taken to `to` through the API; `a1` is the Requester and `hb` the head (team B). */
async function ticketAt(s: Setup, assignee: Member, hours: number, to: Step, minutes = 0) {
  const id = await openTask(s, s.a1.orgToken, [assignee.id]);
  const t = await ticketId(id, s.a1.orgToken, assignee.id);
  await step(t, 'estimate', assignee.orgToken, { hours, minutes });
  await step(t, 'approve-time', s.a1.orgToken);
  await step(t, 'head-approve', s.hb.orgToken);
  if (to !== 'WAITING_START') await step(t, 'start', assignee.orgToken);
  if (to === 'SUBMITTED' || to === 'RECHECK' || to === 'DONE') await step(t, 'submit', assignee.orgToken, { solution: 'Done' });
  if (to === 'RECHECK') await step(t, 'return', s.a1.orgToken, { note: 'Again' });
  if (to === 'DONE') await step(t, 'accept', s.a1.orgToken);
  return { id, t };
}

async function setHours(s: Setup, userId: string, hoursPerDay: number) {
  expect((await api.call('PUT', `/members/${userId}/hours`, { hoursPerDay }, s.org.token)).status).toBe(200);
}

async function dashboard(page: Page) {
  await page.goto('/dashboard');
  await expect(page.getByTestId('dashboard-table')).toBeVisible();
}

const row = (page: Page, userId: string) => page.getByTestId(`dash-${userId}`);

test.describe('REQ-007 workload, warnings and dashboards', { tag: '@REQ-007' }, () => {
  test('in progress and Recheck count; waiting to start does not', { tag: '@AC-1' }, async ({ page }) => {
    const s = await setup('r7ac1');
    await ticketAt(s, s.b1, 16, 'IN_PROGRESS');
    await ticketAt(s, s.b1, 8, 'RECHECK');
    await ticketAt(s, s.b1, 4, 'WAITING_START');
    await enter(page, s.admin, s.org);
    await dashboard(page);
    await expect(page.getByTestId(`dash-days-${s.b1.id}`)).toHaveText('3.0');
    await expect(page.getByTestId(`dash-level-${s.b1.id}`)).toHaveText(T.over);
  });

  test('submitted counts; done does not', { tag: '@AC-2' }, async ({ page }) => {
    const s = await setup('r7ac2');
    await setHours(s, s.b2.id, 4);
    await ticketAt(s, s.b2, 6, 'SUBMITTED');
    await ticketAt(s, s.b2, 10, 'DONE');
    await enter(page, s.admin, s.org);
    await dashboard(page);
    await expect(page.getByTestId(`dash-days-${s.b2.id}`)).toHaveText('1.5');
  });

  test('a head sees their team and every team under it', { tag: '@AC-3' }, async ({ page }) => {
    const s = await setup('r7ac3');
    const nh = await api.addMember(s.org, 'r7ac3-nh');
    const n1 = await api.addMember(s.org, 'r7ac3-n1');
    const north = await s.team('B North', nh.id, s.teamB);
    await s.place(n1.id, north);
    await enter(page, s.hb, s.org);
    await dashboard(page);
    for (const m of [s.hb, s.b1, s.b2, nh, n1]) await expect(row(page, m.id)).toBeVisible();
    for (const m of [s.ha, s.a1]) await expect(row(page, m.id)).toHaveCount(0);
  });

  test('executives and admins see everyone; an employee sees themself', { tag: '@AC-4' }, async ({ page, browser }) => {
    const s = await setup('r7ac4');
    const exec = await api.addMember(s.org, 'r7ac4-exec', { executive: true });
    for (const who of [s.admin, exec]) {
      const p = await (await browser.newContext()).newPage();
      await enter(p, who, s.org);
      await dashboard(p);
      for (const m of [s.ha, s.hb, s.a1, s.b1, s.b2]) await expect(row(p, m.id)).toBeVisible();
    }
    await enter(page, s.b1, s.org);
    await dashboard(page);
    await expect(page.locator('[data-testid^="dash-open-"]')).toHaveCount(1);
    await expect(row(page, s.b1.id)).toBeVisible();
  });

  test('inactive members are not on the dashboard', { tag: '@AC-5' }, async ({ page }) => {
    const s = await setup('r7ac5');
    const gone = await api.addMember(s.org, 'r7ac5-gone');
    expect((await api.call('POST', `/members/${gone.id}/inactivate`, undefined, s.org.token)).status).toBe(200);
    await enter(page, s.admin, s.org);
    await dashboard(page);
    await expect(row(page, s.b1.id)).toBeVisible();
    await expect(row(page, gone.id)).toHaveCount(0);
  });

  test('an admin edits on the member page', { tag: '@AC-6' }, async ({ page }) => {
    const s = await setup('r7ac6');
    await enter(page, s.admin, s.org);
    await page.getByTestId('nav-members').click();
    await openEdit(page, s.b1.email);
    await expect(page).toHaveURL(new RegExp(`/members/${s.b1.id}$`));
    await page.getByTestId(`hours-${s.b1.email}`).fill('6');
    await saveEdit(page);
    await expect(page.getByTestId('members-notice')).toBeVisible();
    await expect(page.getByTestId('member-hours')).toHaveText('6');
  });

  test('another organisation is not on the dashboard', { tag: '@AC-7' }, async ({ page }) => {
    const a = await setup('r7ac7a');
    const b = await setup('r7ac7b');
    await enter(page, b.admin, b.org);
    await dashboard(page);
    await expect(row(page, b.b1.id)).toBeVisible();
    for (const m of [a.admin, a.b1]) await expect(row(page, m.id)).toHaveCount(0);
    expect((await api.call('GET', `/workload/members/${a.b1.id}`, undefined, b.org.token)).status).toBe(404);
  });

  test('room, nearly overloaded and overloaded', { tag: '@AC-8' }, async ({ page }) => {
    const s = await setup('r7ac8');
    await enter(page, s.admin, s.org);
    const level = page.getByTestId(`dash-level-${s.b1.id}`);
    await ticketAt(s, s.b1, 6, 'IN_PROGRESS');
    await dashboard(page);
    await expect(level).toHaveText(T.room);
    await ticketAt(s, s.b1, 1, 'IN_PROGRESS');
    await dashboard(page);
    await expect(level).toHaveText(T.near);
    await ticketAt(s, s.b1, 2, 'IN_PROGRESS');
    await dashboard(page);
    await expect(level).toHaveText(T.over);
  });

  test('warned but not blocked when choosing assignees', { tag: '@AC-9' }, async ({ page }) => {
    const s = await setup('r7ac9');
    await ticketAt(s, s.b1, 9, 'IN_PROGRESS');
    await ticketAt(s, s.b2, 7, 'IN_PROGRESS');
    await enter(page, s.a1, s.org);
    await page.goto(`/projects/${s.projectId}`);
    await page.getByTestId('project-new-task').click();
    // Pick the assignees first: their options appear only after the dialog has opened and reset its form,
    // so text typed earlier would be cleared.
    await page.getByTestId('new-task-assignees').click();
    await page.getByRole('option', { name: new RegExp(s.b1.email) }).click();
    await page.getByRole('option', { name: new RegExp(s.b2.email) }).click();
    await page.keyboard.press('Escape'); // close the list; its overlay covers the dialog title
    await page.getByTestId('new-task-title').fill('Extra work');
    await page.getByTestId('new-task-details').fill('Needs two people');
    await expect(page.getByTestId(`overload-${s.b1.id}`)).toContainText(T.over);
    await expect(page.getByTestId(`overload-${s.b1.id}`)).toContainText('1.1');
    await expect(page.getByTestId(`overload-${s.b2.id}`)).toContainText(T.near);
    await page.getByTestId('new-task-submit').click();
    await expect(page).toHaveURL(/\/tasks\/[\w-]+$/);
  });

  test('an employee sees a colleague page without editing', { tag: '@AC-10' }, async ({ page }) => {
    const s = await setup('r7ac10');
    await ticketAt(s, s.b1, 3, 'IN_PROGRESS');
    await enter(page, s.b2, s.org);
    await page.goto(`/members/${s.b1.id}`);
    await expect(page.getByTestId('member-days')).toHaveText('0.4');
    await expect(page.getByTestId('member-dialog')).toHaveCount(0);
  });

  test('the project page shows its people and Task counts', { tag: '@AC-11' }, async ({ page }) => {
    const s = await setup('r7ac11');
    await ticketAt(s, s.b1, 5, 'IN_PROGRESS');
    await ticketAt(s, s.b2, 2, 'WAITING_START');
    await enter(page, s.a1, s.org);
    await page.goto(`/projects/${s.projectId}`);
    const section = page.getByTestId('project-workload');
    await expect(section.getByTestId(`project-person-${s.b1.id}`)).toContainText('5');
    await expect(section.getByTestId(`project-person-${s.b2.id}`)).toBeVisible();
    await expect(section.getByTestId('count-IN_PROGRESS')).toContainText('2');
  });

  test('a Ticket started longer ago than its estimate is marked', { tag: '@AC-12' }, async ({ page }) => {
    test.setTimeout(150_000);
    const s = await setup('r7ac12');
    const { id } = await ticketAt(s, s.b1, 0, 'IN_PROGRESS', 1); // 1 minute
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    await expect(page.getByTestId(`ticket-over-${s.b1.id}`)).toHaveCount(0);
    await page.waitForTimeout(70_000);
    await page.reload();
    await expect(page.getByTestId(`ticket-over-${s.b1.id}`)).toHaveText(T.overEstimate);
  });

  test('done Tickets show the estimate against the actual time', { tag: '@AC-13' }, async ({ page }) => {
    test.setTimeout(150_000);
    const s = await setup('r7ac13');
    await ticketAt(s, s.b1, 1, 'IN_PROGRESS');
    const { t } = await ticketAt(s, s.b1, 0, 'IN_PROGRESS', 1);
    await new Promise((r) => setTimeout(r, 70_000));
    await step(t, 'submit', s.b1.orgToken, { solution: 'Done' });
    await step(t, 'accept', s.a1.orgToken);
    await enter(page, s.a1, s.org);
    await page.goto(`/members/${s.b1.id}`);
    for (const id of ['member-detail', 'member-workload']) await expect(page.getByTestId(id)).toBeVisible();
    await expect(page.getByTestId('member-open').locator('li')).toHaveCount(1);
    await expect(page.getByTestId(`actual-${t}`)).toBeVisible();
    await expect(page.getByTestId(`over-${t}`)).toHaveText(T.overEstimate);
  });
});
