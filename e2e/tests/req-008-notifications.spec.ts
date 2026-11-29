// REQ-008: web notifications, the bell, live updates, reminders and due-date alerts
// Plan: e2e/specs/req-008-notifications.md · Spec change: openspec/changes/archive/2026-11-24-req-008-notifications
// Every test is tagged with the requirement and the acceptance criterion it proves.
// Written during delivery and run at the final verification before release (CLAUDE.md G4).
// Notifications are written by event handlers, so each check waits for the dispatcher (a few seconds at most).
import { expect, test, type Page } from '@playwright/test';
import { api, unique, type Member } from './helpers/api';
import { enter, openTask, openTaskPage, press, setup, step, ticketId, type Setup } from './helpers/tasks';

const WAIT = { timeout: 15_000 };

/** A Task with a title of its own, so its notifications can be told apart. */
async function task(s: Setup, requesterToken: string, assignees: Member[], extra: Record<string, unknown> = {}) {
  const title = unique('Notify task');
  const id = await openTask(s, requesterToken, assignees.map((m) => m.id), { title, ...extra });
  return { id, title };
}

async function openBell(page: Page) {
  await page.getByTestId('bell').click();
  await expect(page.getByTestId('bell-panel')).toBeVisible();
}

/** The bell item of this type about this Task title. */
const item = (page: Page, type: string, text: string) => page.getByTestId('bell-panel').getByTestId(`notification-${type}`).filter({ hasText: text });

/** Reload until the notification shows; the stream makes this unnecessary, but a reload keeps the check focused. */
async function expectInBell(page: Page, type: string, text: string) {
  await expect(async () => {
    await page.reload();
    await openBell(page);
    await expect(item(page, type, text)).toBeVisible({ timeout: 1_000 });
  }).toPass(WAIT);
}

test.describe('REQ-008 notifications', { tag: '@REQ-008' }, () => {
  test('the assignee sees a new notification and it opens the Task', { tag: '@AC-1' }, async ({ page }) => {
    const s = await setup('r8ac1');
    const t = await task(s, s.a1.orgToken, [s.b1]);
    await enter(page, s.b1, s.org);
    await expectInBell(page, 'TICKET_STEP', t.title);
    await expect(item(page, 'TICKET_STEP', t.title)).toContainText('Assign งาน');
    await item(page, 'TICKET_STEP', t.title).getByRole('button').first().click();
    await expect(page).toHaveURL(new RegExp(`/tasks/${t.id}$`));
  });

  test('estimate tells the Requester; approving the time tells the head', { tag: '@AC-2' }, async ({ page, browser }) => {
    const s = await setup('r8ac2');
    const t = await task(s, s.a1.orgToken, [s.b1]);
    const k = await ticketId(t.id, s.a1.orgToken, s.b1.id);
    await step(k, 'estimate', s.b1.orgToken, { hours: 2, minutes: 0 });
    await enter(page, s.a1, s.org);
    await expectInBell(page, 'TICKET_STEP', t.title);
    await expect(item(page, 'TICKET_STEP', t.title)).toContainText('รอคุณอนุมัติเวลา');

    await step(k, 'approve-time', s.a1.orgToken);
    const head = await browser.newPage();
    await enter(head, s.hb, s.org);
    await expectInBell(head, 'TICKET_STEP', t.title);
    await expect(item(head, 'TICKET_STEP', t.title)).toContainText('ในฐานะหัวหน้า');
  });

  test('submit tells the Requester; Recheck tells the assignee', { tag: '@AC-3' }, async ({ page, browser }) => {
    const s = await setup('r8ac3');
    const t = await task(s, s.a1.orgToken, [s.b1]);
    const k = await ticketId(t.id, s.a1.orgToken, s.b1.id);
    await step(k, 'estimate', s.b1.orgToken, { hours: 2, minutes: 0 });
    await step(k, 'approve-time', s.a1.orgToken);
    await step(k, 'head-approve', s.hb.orgToken);
    await step(k, 'start', s.b1.orgToken);
    await step(k, 'submit', s.b1.orgToken, { solution: 'Fixed' });
    await enter(page, s.a1, s.org);
    // The Requester also has the earlier "estimated" item for this Task, so wait for the submit item itself.
    await expect(async () => {
      await page.reload();
      await openBell(page);
      await expect(item(page, 'TICKET_STEP', t.title).filter({ hasText: 'ส่งงาน' })).toBeVisible({ timeout: 1_000 });
    }).toPass(WAIT);

    await step(k, 'return', s.a1.orgToken, { note: 'Again' });
    const assignee = await browser.newPage();
    await enter(assignee, s.b1, s.org);
    await expect(async () => {
      await assignee.reload();
      await openBell(assignee);
      await expect(item(assignee, 'TICKET_STEP', t.title).filter({ hasText: 'Recheck' })).toBeVisible({ timeout: 1_000 });
    }).toPass(WAIT);
  });

  test('a transfer request tells the person asked', { tag: '@AC-4' }, async ({ page }) => {
    const s = await setup('r8ac4');
    const t = await task(s, s.a1.orgToken, [s.b1]);
    await step(await ticketId(t.id, s.a1.orgToken, s.b1.id), 'transfer', s.b1.orgToken, { userId: s.b2.id });
    await enter(page, s.b2, s.org);
    await expectInBell(page, 'TICKET_STEP', t.title);
    await expect(item(page, 'TICKET_STEP', t.title)).toContainText('ขอโอนงาน');
  });

  test('cancelling a Ticket, or closing the project, tells the assignee', { tag: '@AC-5' }, async ({ page }) => {
    const s = await setup('r8ac5');
    const cancelled = await task(s, s.a1.orgToken, [s.b1]);
    await step(await ticketId(cancelled.id, s.a1.orgToken, s.b1.id), 'cancel', s.a1.orgToken);
    const projectId = await s.project();
    const closing = await task(s, s.a1.orgToken, [s.b1], { projectId });
    expect((await api.call('POST', `/projects/${projectId}/status`, { action: 'CLOSE' }, s.org.token)).status).toBe(200);
    await enter(page, s.b1, s.org);
    await expectInBell(page, 'TICKET_CANCELLED', cancelled.title);
    await expect(item(page, 'TICKET_CANCELLED', closing.title)).toContainText('ปิดโปรเจกต์');
  });

  test('a head who opens the Task and approves the time is not told about their own step', { tag: '@AC-6' }, async ({ page }) => {
    const s = await setup('r8ac6');
    const t = await task(s, s.hb.orgToken, [s.b1]);
    const k = await ticketId(t.id, s.hb.orgToken, s.b1.id);
    await step(k, 'estimate', s.b1.orgToken, { hours: 1, minutes: 0 });
    await enter(page, s.hb, s.org);
    await openTaskPage(page, t.id);
    await press(page, 'APPROVE_TIME', s.b1.id);
    await expectInBell(page, 'TICKET_STEP', t.title); // the estimate, which was their turn as Requester
    await expect(item(page, 'TICKET_STEP', t.title)).toHaveCount(1);
    await expect(item(page, 'TICKET_STEP', t.title).filter({ hasText: 'ในฐานะหัวหน้า' })).toHaveCount(0);
  });

  test('read all clears the unread count', { tag: '@AC-7' }, async ({ page }) => {
    const s = await setup('r8ac7');
    const titles: string[] = [];
    for (let i = 0; i < 3; i++) titles.push((await task(s, s.a1.orgToken, [s.b1])).title);
    await enter(page, s.b1, s.org);
    for (const title of titles) await expectInBell(page, 'TICKET_STEP', title);
    await expect(page.getByTestId('bell-count')).toBeVisible();
    await page.getByTestId('bell-read-all').click();
    await expect(page.getByTestId('bell-count')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('bell-count')).toHaveCount(0);
  });

  test('each organisation shows only its own; an invitation shows in every organisation', { tag: ['@AC-8', '@AC-13'] }, async ({ page }) => {
    const a = await setup('r8ac8a');
    const bAdmin = await api.signUp('r8ac8b');
    const b = await api.createOrg(bAdmin, unique('r8ac8b Co'), 'sample-small', 'BBB');
    const bReq = await api.addMember(b, 'r8ac8b-req');
    // AC-13: B invites b1 of A, who already has an account
    const inv = await api.invite(b.token, a.b1.email);
    await enter(page, a.b1, a.org);
    await expectInBell(page, 'INVITED', b.name);
    // AC-8: b1 joins B and gets work there; in A that work is not shown
    expect((await api.call('POST', `/me/invitations/${inv.id}/accept`, undefined, a.b1.token)).status).toBe(200);
    const bProject = await api.call('POST', '/projects', { name: unique('P'), startDate: '2026-01-01', ownerUserId: bAdmin.id }, b.token);
    expect((await api.call('POST', `/projects/${bProject.body.project.id}/status`, { action: 'PUBLISH' }, b.token)).status).toBe(200);
    const title = unique('Work in B');
    const r = await api.call('POST', '/tasks', { projectId: bProject.body.project.id, title, details: 'x', assigneeUserIds: [a.b1.id] }, bReq.orgToken);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    await page.waitForTimeout(3_000); // give the dispatcher time; the row must still not show in A
    await page.reload();
    await openBell(page);
    await expect(item(page, 'TICKET_STEP', title)).toHaveCount(0);
    await page.getByTestId('org-switcher').click();
    await page.getByRole('option', { name: b.name }).click();
    await expect(page).toHaveURL(/\/todo$/);
    await expectInBell(page, 'TICKET_STEP', title);
  });

  test('remind the assignee once a day; nothing to remind while in progress', { tag: '@AC-9' }, async ({ page, browser }) => {
    const s = await setup('r8ac9');
    const t = await task(s, s.a1.orgToken, [s.b1, s.b2]);
    const k2 = await ticketId(t.id, s.a1.orgToken, s.b2.id);
    await step(k2, 'estimate', s.b2.orgToken, { hours: 1, minutes: 0 });
    await step(k2, 'approve-time', s.a1.orgToken);
    await step(k2, 'head-approve', s.hb.orgToken);
    await step(k2, 'start', s.b2.orgToken);
    await enter(page, s.a1, s.org);
    await openTaskPage(page, t.id);
    await expect(page.getByTestId(`act-REMIND-${s.b2.id}`)).toHaveCount(0); // in progress: no Remind
    await press(page, 'REMIND', s.b1.id);
    await expect(page.getByTestId(`act-REMIND-${s.b1.id}`)).toBeDisabled();
    await expect(page.getByTestId(`remind-again-${s.b1.id}`)).toBeVisible();
    const again = await api.call('POST', `/tickets/${await ticketId(t.id, s.a1.orgToken, s.b1.id)}/remind`, {}, s.a1.orgToken);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('REMIND_TOO_SOON');

    const assignee = await browser.newPage();
    await enter(assignee, s.b1, s.org);
    await expectInBell(assignee, 'REMINDER', t.title);
    await expect(item(assignee, 'REMINDER', t.title)).toContainText('ทวงให้ประเมินเวลา');
  });

  test('remind the head while the Ticket waits for head approval', { tag: '@AC-10' }, async ({ page, browser }) => {
    const s = await setup('r8ac10');
    const t = await task(s, s.a1.orgToken, [s.b1]);
    const k = await ticketId(t.id, s.a1.orgToken, s.b1.id);
    await step(k, 'estimate', s.b1.orgToken, { hours: 1, minutes: 0 });
    await step(k, 'approve-time', s.a1.orgToken);
    await enter(page, s.a1, s.org);
    await openTaskPage(page, t.id);
    await expect(page.getByTestId(`act-REMIND-${s.b1.id}`)).toContainText('ทวงหัวหน้า');
    await press(page, 'REMIND', s.b1.id);
    const head = await browser.newPage();
    await enter(head, s.hb, s.org);
    await expectInBell(head, 'REMINDER', t.title);
    await expect(item(head, 'REMINDER', t.title)).toContainText('ทวงให้คุณอนุมัติ');
  });

  test('the bell count goes up without reloading the page', { tag: '@AC-11' }, async ({ page }) => {
    const s = await setup('r8ac11');
    await enter(page, s.b1, s.org);
    await page.getByTestId('bell').click();
    await page.getByTestId('bell-read-all').click(); // clear the invitation from joining
    await expect(page.getByTestId('bell-count')).toHaveCount(0);
    await page.keyboard.press('Escape');
    const t = await task(s, s.a1.orgToken, [s.b1]);
    await expect(page.getByTestId('bell-count')).toHaveText('1', WAIT); // no reload: the live stream
    await openBell(page);
    await expect(item(page, 'TICKET_STEP', t.title)).toBeVisible();
  });

  test('roles and project positions tell the member', { tag: '@AC-12' }, async ({ page }) => {
    const s = await setup('r8ac12');
    expect((await api.call('PATCH', `/members/${s.b1.id}/roles`, { executive: true }, s.org.token)).status).toBe(200);
    expect((await api.call('PUT', `/projects/${s.projectId}/positions`, { managers: [s.b1.id], seniors: [] }, s.org.token)).status).toBe(200);
    expect((await api.call('PUT', `/projects/${s.projectId}/positions`, { managers: [], seniors: [] }, s.org.token)).status).toBe(200);
    await enter(page, s.b1, s.org);
    await expectInBell(page, 'ROLES_CHANGED', 'ผู้บริหาร');
    await expect(item(page, 'POSITION_CHANGED', 'ตั้งคุณเป็น Project Manager')).toBeVisible();
    await expect(item(page, 'POSITION_CHANGED', 'เอาคุณออกจาก Project Manager')).toBeVisible();
  });

  // AC-14 at 08:00 needs the clock moved, which e2e cannot do: the DB test [REQ-008][AC-14] runs the job at chosen
  // times. Here a Task due in 20 minutes gets the 30-minute reminder from the real job, which runs every minute.
  test('due within 30 minutes: the assignee with unfinished work is told; a done one is not', { tag: '@AC-14' }, async ({ page, browser }) => {
    test.setTimeout(180_000);
    const s = await setup('r8ac14');
    const dueAt = new Date(Date.now() + 20 * 60_000).toISOString();
    const t = await task(s, s.a1.orgToken, [s.b1, s.b2], { dueAt });
    for (const m of [s.b1, s.b2]) {
      const k = await ticketId(t.id, s.a1.orgToken, m.id);
      await step(k, 'estimate', m.orgToken, { hours: 1, minutes: 0 });
      await step(k, 'approve-time', s.a1.orgToken);
      await step(k, 'head-approve', s.hb.orgToken);
      await step(k, 'start', m.orgToken);
      if (m === s.b2) {
        await step(k, 'submit', m.orgToken, { solution: 'Done' });
        await step(k, 'accept', s.a1.orgToken);
      }
    }
    await enter(page, s.b1, s.org);
    await expect(async () => {
      await page.reload();
      await openBell(page);
      await expect(item(page, 'DUE_SOON', t.title)).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 120_000, intervals: [5_000] });
    const done = await browser.newPage();
    await enter(done, s.b2, s.org);
    await openBell(done);
    await expect(item(done, 'DUE_SOON', t.title)).toHaveCount(0);
  });

  // AC-15's 31-day-old part is in the DB test [REQ-008][AC-15], which writes an old row; e2e checks deleting.
  test('a user deletes their own notification', { tag: '@AC-15' }, async ({ page }) => {
    const s = await setup('r8ac15');
    const t = await task(s, s.a1.orgToken, [s.b1]);
    await enter(page, s.b1, s.org);
    await expectInBell(page, 'TICKET_STEP', t.title);
    await item(page, 'TICKET_STEP', t.title).getByTestId('bell-delete').click();
    await expect(item(page, 'TICKET_STEP', t.title)).toHaveCount(0);
    await page.reload();
    await openBell(page);
    await expect(item(page, 'TICKET_STEP', t.title)).toHaveCount(0);
  });
});
