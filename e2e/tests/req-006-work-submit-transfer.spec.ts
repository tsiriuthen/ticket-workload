// REQ-006: start work, submit, recheck, done, transfer, more Tickets and Mark as Done (with REQ-005 v5)
// Plan: e2e/specs/req-006-work-submit-transfer.md · Spec change: openspec/changes/archive/2026-11-24-req-006-work-submit-transfer
// Every test is tagged with the requirement and the acceptance criterion it proves.
// Written during delivery and run at the final verification before release (CLAUDE.md G4).
// Expected texts are the screen texts in web/src/app/core/messages.ts.
import { expect, test, type Page } from '@playwright/test';
import { api, pick, type Member } from './helpers/api';
import { enter, openTask, openTaskPage, press, setup, step, ticketId, ticketStatus, toHead, type Setup } from './helpers/tasks';

const T = {
  waitingStart: 'รอเริ่มงาน',
  inProgress: 'กำลังทำ',
  submitted: 'ส่งงาน',
  recheck: 'Recheck',
  done: 'Done',
  waitingTransfer: 'รอรับโอน',
  waitingEstimate: 'รอประเมิน',
  cancelled: 'ยกเลิก',
  allDone: 'งานเสร็จหมด',
  taskDone: 'เสร็จ',
  solutionRequired: 'กรุณาใส่ Solution',
  noteRequired: 'กรุณาใส่ Note ว่าทำไมไม่ผ่าน',
  returned: 'ส่งกลับ (Recheck)',
  submittedHistory: 'ส่งงาน',
};
const SOLUTION = { solution: 'Fixed the monthly query' };

/** Estimate, approve the time, head approves and start, all through the API. */
async function toWork(s: Setup, ticket: string, assignee: Member, requesterToken = s.a1.orgToken, head = s.hb) {
  await toHead(ticket, assignee, requesterToken);
  await step(ticket, 'head-approve', head.orgToken);
  await step(ticket, 'start', assignee.orgToken);
}

/** A Ticket through to done by API. */
async function toDone(s: Setup, ticket: string, assignee: Member) {
  await toWork(s, ticket, assignee);
  await step(ticket, 'submit', assignee.orgToken, SOLUTION);
  await step(ticket, 'accept', s.a1.orgToken);
}

async function fillAndSubmit(page: Page, field: string, text: string) {
  await page.getByTestId(field).fill(text);
  await page.getByTestId('step-submit').click();
}

test.describe('REQ-006 work, submit, transfer and Mark as Done', { tag: '@REQ-006' }, () => {
  test('the assignee starts an approved Ticket', { tag: '@AC-1' }, async ({ page }) => {
    const s = await setup('r6ac1');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    await toHead(t, s.b1, s.a1.orgToken);
    await step(t, 'head-approve', s.hb.orgToken);
    await enter(page, s.b1, s.org);
    await openTaskPage(page, id);
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.waitingStart);
    await press(page, 'START', s.b1.id);
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.inProgress);
    await expect(page.getByTestId(`ticket-started-${s.b1.id}`)).toBeVisible();
  });

  test('a direct head as Requester: waiting to start at once', { tag: '@AC-2' }, async ({ page }) => {
    const s = await setup('r6ac2');
    const id = await openTask(s, s.hb.orgToken, [s.b1.id]);
    await step(await ticketId(id, s.hb.orgToken, s.b1.id), 'estimate', s.b1.orgToken, { hours: 2, minutes: 0 });
    await enter(page, s.hb, s.org);
    await openTaskPage(page, id);
    await press(page, 'APPROVE_TIME', s.b1.id);
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.waitingStart);
  });

  test('a solution is required and at most 500 characters', { tag: '@AC-3' }, async ({ page, browser }) => {
    const s = await setup('r6ac3');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    await toWork(s, t, s.b1);
    const long = await api.call('POST', `/tickets/${t}/submit`, { solution: 'x'.repeat(501) }, s.b1.orgToken);
    expect(long.status).toBe(400);
    await enter(page, s.b1, s.org);
    await openTaskPage(page, id);
    await press(page, 'SUBMIT', s.b1.id);
    await page.getByTestId('step-submit').click();
    await expect(page.getByTestId('step-error')).toHaveText(T.solutionRequired);
    await fillAndSubmit(page, 'step-solution', 'Fixed the monthly query');
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.submitted);
    const requester = await (await browser.newContext()).newPage();
    await enter(requester, s.a1, s.org);
    await openTaskPage(requester, id);
    await expect(requester.getByTestId(`ticket-solution-${s.b1.id}`)).toContainText('Fixed the monthly query');
  });

  test('accepting makes the Ticket done with its times', { tag: '@AC-4' }, async ({ page }) => {
    const s = await setup('r6ac4');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    await toWork(s, t, s.b1);
    await step(t, 'submit', s.b1.orgToken, SOLUTION);
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    await press(page, 'ACCEPT', s.b1.id);
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.done);
    for (const what of ['started', 'done', 'elapsed']) await expect(page.getByTestId(`ticket-${what}-${s.b1.id}`)).toBeVisible();
  });

  test('returning needs a note; the assignee sees it', { tag: '@AC-5' }, async ({ page, browser }) => {
    const s = await setup('r6ac5');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    await toWork(s, t, s.b1);
    await step(t, 'submit', s.b1.orgToken, SOLUTION);
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    await press(page, 'RETURN', s.b1.id);
    await page.getByTestId('step-submit').click();
    await expect(page.getByTestId('step-error')).toHaveText(T.noteRequired);
    await fillAndSubmit(page, 'step-note', 'Totals still wrong');
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.recheck);
    const assignee = await (await browser.newContext()).newPage();
    await enter(assignee, s.b1, s.org);
    await openTaskPage(assignee, id);
    await expect(assignee.getByTestId(`ticket-note-${s.b1.id}`)).toContainText('Totals still wrong');
  });

  test('restarting after Recheck, more than once', { tag: '@AC-6' }, async ({ page }) => {
    const s = await setup('r6ac6');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    await toWork(s, t, s.b1);
    await enter(page, s.b1, s.org);
    for (let round = 1; round <= 3; round++) {
      await step(t, 'submit', s.b1.orgToken, SOLUTION);
      await step(t, 'return', s.a1.orgToken, { note: `Round ${round}` });
      await openTaskPage(page, id);
      await press(page, 'RESTART', s.b1.id);
      await expect(ticketStatus(page, s.b1.id)).toHaveText(T.inProgress);
    }
    const history = (await api.call('GET', `/tasks/${id}`, undefined, s.a1.orgToken)).body.history as any[];
    expect(history.filter((h) => h.action === 'STARTED' || h.action === 'RESTARTED')).toHaveLength(4);
  });

  test('a done Ticket stays done; a new Ticket may go to the same person', { tag: '@AC-7' }, async ({ page }) => {
    const s = await setup('r6ac7');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    await toDone(s, await ticketId(id, s.a1.orgToken, s.b1.id), s.b1);
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    await expect(page.getByTestId(`ticket-${s.b1.id}`).locator('[data-testid^="act-"]')).toHaveCount(0);
    await page.getByTestId('task-add-assignees').click();
    await page.getByTestId('add-assignees').click();
    await page.getByRole('option', { name: new RegExp(s.b1.email) }).click();
    await page.keyboard.press('Escape');
    // Read the Tickets only after the save has answered, or the new one may not exist yet.
    const saved = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith(`/tasks/${id}/tickets`));
    await page.getByTestId('add-save').click();
    expect((await saved).ok()).toBe(true);
    const tickets = (await api.call('GET', `/tasks/${id}`, undefined, s.a1.orgToken)).body.tickets as any[];
    expect(tickets.map((x) => x.status)).toEqual(['DONE', 'WAITING_ESTIMATE']);
  });

  test('a transfer to a teammate is accepted', { tag: '@AC-8' }, async ({ page, browser }) => {
    const s = await setup('r6ac8');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    await toWork(s, t, s.b1);
    await enter(page, s.b1, s.org);
    await openTaskPage(page, id);
    await press(page, 'REQUEST_TRANSFER', s.b1.id);
    await pick(page, page.getByTestId('step-transfer-to'), `r6ac8-b2 (${s.b2.email})`);
    await page.getByTestId('step-submit').click();
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.waitingTransfer);
    const b2 = await (await browser.newContext()).newPage();
    await enter(b2, s.b2, s.org);
    await openTaskPage(b2, id);
    await press(b2, 'ACCEPT_TRANSFER', s.b1.id);
    await expect(ticketStatus(b2, s.b2.id)).toHaveText(T.waitingStart);
    const after = (await api.call('GET', `/tasks/${id}`, undefined, s.a1.orgToken)).body.tickets[0];
    expect(after.estimateMinutes).toBe(240);
    await page.reload();
    await expect(page.locator('[data-testid^="act-"]')).toHaveCount(0);
    await press(b2, 'START', s.b2.id);
    await expect(b2.getByTestId(`ticket-started-${s.b2.id}`)).toBeVisible();
  });

  test('waiting for estimate and Recheck keep their step after a transfer', { tag: '@AC-9' }, async ({ page }) => {
    const s = await setup('r6ac9');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    await step(t, 'transfer', s.b1.orgToken, { userId: s.b2.id });
    await step(t, 'transfer/accept', s.b2.orgToken);
    const id2 = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t2 = await ticketId(id2, s.a1.orgToken, s.b1.id);
    await toWork(s, t2, s.b1);
    await step(t2, 'submit', s.b1.orgToken, SOLUTION);
    await step(t2, 'return', s.a1.orgToken, { note: 'Check totals' });
    await step(t2, 'transfer', s.b1.orgToken, { userId: s.b2.id });
    await step(t2, 'transfer/accept', s.b2.orgToken);
    await enter(page, s.b2, s.org);
    await openTaskPage(page, id);
    await expect(ticketStatus(page, s.b2.id)).toHaveText(T.waitingEstimate);
    await openTaskPage(page, id2);
    await expect(ticketStatus(page, s.b2.id)).toHaveText(T.recheck);
    await expect(page.getByTestId(`ticket-note-${s.b2.id}`)).toContainText('Check totals');
  });

  test('a transfer is declined or cancelled', { tag: '@AC-10' }, async ({ page, browser }) => {
    const s = await setup('r6ac10');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    await toWork(s, t, s.b1);
    await step(t, 'transfer', s.b1.orgToken, { userId: s.b2.id });
    const b2 = await (await browser.newContext()).newPage();
    await enter(b2, s.b2, s.org);
    await openTaskPage(b2, id);
    await press(b2, 'DECLINE_TRANSFER', s.b1.id);
    await enter(page, s.b1, s.org);
    await openTaskPage(page, id);
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.inProgress);
    await step(t, 'transfer', s.b1.orgToken, { userId: s.b2.id });
    await page.reload();
    await press(page, 'CANCEL_TRANSFER', s.b1.id);
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.inProgress);
  });

  test('only the same team; not the head; not without a team', { tag: '@AC-11' }, async ({ page }) => {
    const s = await setup('r6ac11');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    for (const to of [s.ha.id, s.hb.id]) {
      expect((await api.call('POST', `/tickets/${t}/transfer`, { userId: to }, s.b1.orgToken)).body.code).toBe('TRANSFER_NOT_SAME_TEAM');
    }
    const loner = await api.addMember(s.org, 'r6ac11-loner');
    const id2 = await openTask(s, s.a1.orgToken, [loner.id]);
    const t2 = await ticketId(id2, s.a1.orgToken, loner.id);
    expect((await api.call('POST', `/tickets/${t2}/transfer`, { userId: s.b2.id }, loner.orgToken)).body.code).toBe('TRANSFER_NO_TEAM');
    await enter(page, s.b1, s.org);
    await openTaskPage(page, id);
    await press(page, 'REQUEST_TRANSFER', s.b1.id);
    await page.getByTestId('step-transfer-to').click();
    await expect(page.getByRole('option')).toHaveCount(1);
    await expect(page.getByRole('option', { name: new RegExp(s.b2.email) })).toBeVisible();
  });

  test('only some steps can be transferred', { tag: '@AC-12' }, async ({ page }) => {
    const s = await setup('r6ac12');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    await enter(page, s.b1, s.org);
    const canTransfer = async (yes: boolean) => {
      await openTaskPage(page, id);
      await expect(ticketStatus(page, s.b1.id)).toBeVisible();
      await expect(page.getByTestId(`act-REQUEST_TRANSFER-${s.b1.id}`)).toHaveCount(yes ? 1 : 0);
    };
    await canTransfer(true); // waiting for estimate
    await step(t, 'estimate', s.b1.orgToken, { hours: 4, minutes: 0 });
    await canTransfer(false); // waiting for the Requester
    await step(t, 'approve-time', s.a1.orgToken);
    await step(t, 'head-approve', s.hb.orgToken);
    await canTransfer(true); // waiting to start
    await step(t, 'start', s.b1.orgToken);
    await step(t, 'submit', s.b1.orgToken, SOLUTION);
    await canTransfer(false); // submitted
    await step(t, 'return', s.a1.orgToken, { note: 'Again' });
    await canTransfer(true); // Recheck
  });

  test('adding Tickets; not to a done Task or in a project on hold', { tag: '@AC-13' }, async ({ page }) => {
    const s = await setup('r6ac13');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    await page.getByTestId('task-add-assignees').click();
    await page.getByTestId('add-assignees').click();
    await page.getByRole('option', { name: new RegExp(s.b2.email) }).click();
    await page.keyboard.press('Escape');
    await page.getByTestId('add-save').click();
    await expect(ticketStatus(page, s.b2.id)).toHaveText(T.waitingEstimate);
    const done = await openTask(s, s.a1.orgToken, [s.b1.id]);
    await toDone(s, await ticketId(done, s.a1.orgToken, s.b1.id), s.b1);
    expect((await api.call('POST', `/tasks/${done}/mark-done`, {}, s.a1.orgToken)).status).toBe(200);
    await openTaskPage(page, done);
    await expect(page.getByTestId('task-title')).toBeVisible();
    await expect(page.getByTestId('task-add-assignees')).toHaveCount(0);
    const held = await openTask(s, s.a1.orgToken, [s.b1.id]);
    expect((await api.call('POST', `/projects/${s.projectId}/status`, { action: 'HOLD' }, s.org.token)).status).toBe(200);
    await openTaskPage(page, held);
    await expect(page.getByTestId('task-title')).toBeVisible();
    await expect(page.getByTestId('task-add-assignees')).toHaveCount(0);
  });

  test('Task status with done, submitted and Recheck; only the Requester marks done', { tag: '@AC-14' }, async ({ page, browser }) => {
    const s = await setup('r6ac14');
    const b3 = await api.addMember(s.org, 'r6ac14-b3');
    expect((await api.call('PUT', `/members/${b3.id}/team`, { teamId: s.teamB }, s.org.token)).status).toBe(200);
    const id = await openTask(s, s.a1.orgToken, [s.b1.id, s.b2.id, b3.id]);
    const [t1, t2, t3] = await Promise.all([s.b1, s.b2, b3].map((m) => ticketId(id, s.a1.orgToken, m.id)));
    await toDone(s, t1!, s.b1);
    await toWork(s, t2!, s.b2);
    await step(t2!, 'submit', s.b2.orgToken, SOLUTION);
    await toWork(s, t3!, b3);
    await step(t3!, 'submit', b3.orgToken, SOLUTION);
    await step(t3!, 'return', s.a1.orgToken, { note: 'Again' });
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    await expect(page.getByTestId('task-status')).toHaveText(T.inProgress);
    await step(t2!, 'accept', s.a1.orgToken);
    await step(t3!, 'cancel', s.a1.orgToken);
    await page.reload();
    await expect(page.getByTestId('task-status')).toHaveText(T.allDone);
    const assignee = await (await browser.newContext()).newPage();
    await enter(assignee, s.b1, s.org);
    await openTaskPage(assignee, id);
    await expect(assignee.getByTestId('task-title')).toBeVisible();
    await expect(assignee.getByTestId('task-mark-done')).toHaveCount(0);
    await page.getByTestId('task-mark-done').click();
    await page.getByTestId('mark-done-submit').click();
    await expect(page.getByTestId('task-status')).toHaveText(T.taskDone);
    await expect(page.getByTestId('task-mark-done')).toHaveCount(0);
  });

  test('the new steps can be cancelled', { tag: '@AC-15' }, async ({ page }) => {
    const s = await setup('r6ac15');
    const b3 = await api.addMember(s.org, 'r6ac15-b3');
    expect((await api.call('PUT', `/members/${b3.id}/team`, { teamId: s.teamB }, s.org.token)).status).toBe(200);
    const id = await openTask(s, s.a1.orgToken, [s.b1.id, s.b2.id]);
    const t1 = await ticketId(id, s.a1.orgToken, s.b1.id);
    const t2 = await ticketId(id, s.a1.orgToken, s.b2.id);
    await toHead(t1, s.b1, s.a1.orgToken);
    await step(t1, 'head-approve', s.hb.orgToken); // waiting to start
    await toWork(s, t2, s.b2);
    await step(t2, 'transfer', s.b2.orgToken, { userId: b3.id }); // waiting for transfer
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    for (const who of [s.b1.id, s.b2.id]) {
      await press(page, 'CANCEL', who);
      await page.getByTestId('step-submit').click();
      await expect(ticketStatus(page, who)).toHaveText(T.cancelled);
    }
    const id2 = await openTask(s, s.a1.orgToken, [s.b1.id, s.b2.id]);
    const s1 = await ticketId(id2, s.a1.orgToken, s.b1.id);
    const s2 = await ticketId(id2, s.a1.orgToken, s.b2.id);
    await toWork(s, s1, s.b1);
    await step(s1, 'submit', s.b1.orgToken, SOLUTION); // submitted
    await toWork(s, s2, s.b2);
    await step(s2, 'submit', s.b2.orgToken, SOLUTION);
    await step(s2, 'return', s.a1.orgToken, { note: 'No' }); // Recheck
    await openTaskPage(page, id2);
    for (const who of [s.b1.id, s.b2.id]) {
      await press(page, 'CANCEL', who);
      await page.getByTestId('step-submit').click();
      await expect(ticketStatus(page, who)).toHaveText(T.cancelled);
    }
  });

  test('Todo and Follow up through the work steps', { tag: '@AC-16' }, async ({ page, browser }) => {
    const s = await setup('r6ac16');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    const assignee = await (await browser.newContext()).newPage();
    await enter(page, s.a1, s.org);
    await enter(assignee, s.b1, s.org);
    const rowIn = async (p: Page, list: 'todo' | 'follow-up', yes: boolean) => {
      await p.goto(`/${list}`);
      await expect(p.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(p.getByTestId(`row-${t}`)).toHaveCount(yes ? 1 : 0);
    };
    await toHead(t, s.b1, s.a1.orgToken);
    await step(t, 'head-approve', s.hb.orgToken);
    await rowIn(assignee, 'todo', true); // waiting to start
    await step(t, 'start', s.b1.orgToken);
    await step(t, 'submit', s.b1.orgToken, SOLUTION);
    await rowIn(page, 'todo', true);
    await rowIn(assignee, 'follow-up', true);
    await step(t, 'return', s.a1.orgToken, { note: 'Again' });
    await rowIn(assignee, 'todo', true);
    await rowIn(page, 'follow-up', true);
    await step(t, 'restart', s.b1.orgToken);
    await step(t, 'submit', s.b1.orgToken, SOLUTION);
    await step(t, 'accept', s.a1.orgToken);
    for (const p of [page, assignee]) {
      await rowIn(p, 'todo', false);
      await rowIn(p, 'follow-up', false);
    }
    await page.goto('/todo');
    await expect(page.getByTestId(`mark-done-${id}`)).toBeVisible();
  });

  test('the history shows every work step with the solution and the note', { tag: '@AC-17' }, async ({ page }) => {
    const s = await setup('r6ac17');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    await toWork(s, t, s.b1);
    await step(t, 'submit', s.b1.orgToken, SOLUTION);
    await step(t, 'return', s.a1.orgToken, { note: 'Totals' });
    await step(t, 'restart', s.b1.orgToken);
    await step(t, 'submit', s.b1.orgToken, { solution: 'Totals fixed' });
    await step(t, 'accept', s.a1.orgToken);
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    const history = page.getByTestId('task-history');
    for (const text of ['เริ่มงาน', 'รับงานใหม่', 'ให้ผ่าน', `${T.returned}`, 'Totals', 'Totals fixed', T.submittedHistory]) await expect(history).toContainText(text);
  });

  test('closing a project leaves done Tickets done', { tag: '@AC-18' }, async ({ page }) => {
    const s = await setup('r6ac18');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id, s.b2.id]);
    const t1 = await ticketId(id, s.a1.orgToken, s.b1.id);
    const t2 = await ticketId(id, s.a1.orgToken, s.b2.id);
    await toDone(s, t1, s.b1);
    await toWork(s, t2, s.b2);
    await enter(page, s.admin, s.org);
    await page.goto(`/projects/${s.projectId}`);
    await page.getByTestId('action-CLOSE').click();
    await expect(page.getByTestId('close-warning')).toContainText('1 ใบ');
    await page.getByTestId('close-warning-confirm').click();
    await expect(page.getByTestId('detail-status')).toHaveText('ปิดแล้ว');
    await expect
      .poll(async () => ((await api.call('GET', `/tasks/${id}`, undefined, s.a1.orgToken)).body.tickets as any[]).map((x) => x.status).sort().join(','), { timeout: 15_000 })
      .toBe('CANCELLED,DONE');
  });
});
