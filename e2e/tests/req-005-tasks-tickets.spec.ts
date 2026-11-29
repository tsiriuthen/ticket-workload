// REQ-005: Tasks and Tickets: opening work, estimates and two-step approval
// Updated for REQ-005 v5 (REQ-006): approval now leads to waiting to start.
// Plan: e2e/specs/req-005-tasks-tickets.md · Spec change: openspec/changes/archive/2026-11-24-req-005-tasks-tickets
// Every test is tagged with the requirement and the acceptance criterion it proves.
// Written during delivery and run at the final verification before release (CLAUDE.md G4).
// Expected texts are the screen texts in web/src/app/core/messages.ts.
import { expect, test, type Page } from '@playwright/test';
import { api, logIn, pick, unique, type Account, type Member, type Organization } from './helpers/api';

const T = {
  waitingEstimate: 'รอประเมิน',
  waitingRequester: 'รอ Requester อนุมัติเวลา',
  hold: 'Hold',
  waitingHead: 'รอหัวหน้าอนุมัติ',
  sentBack: 'ตีกลับ',
  rejected: 'ปฏิเสธ',
  inProgress: 'กำลังทำ',
  waitingStart: 'รอเริ่มงาน', // REQ-005 v5 BR-16
  cancelled: 'ยกเลิก',
  pending: 'รอดำเนินการ',
  waitingApproval: 'รออนุมัติ',
  normal: 'ปกติ',
  required: 'กรุณากรอกช่องนี้',
  reasonRequired: 'กรุณาใส่เหตุผล',
  estimateInvalid: 'ชั่วโมงและนาทีต้องเป็นจำนวนเต็ม นาที 0–59 และรวมต้องมากกว่าศูนย์',
  notFound: 'ไม่พบ Task นี้ หรือคุณไม่เกี่ยวข้องกับ Task นี้',
  newerRevision: 'Task มี Revision ใหม่กว่าที่ประเมินไว้',
  edited: 'แก้ Task',
  headSkipped: 'ข้ามขั้นหัวหน้า (Requester เป็นหัวหน้าโดยตรง)',
  cancelledByClose: 'ยกเลิกเพราะปิดโปรเจกต์',
};

interface Setup {
  admin: Account;
  org: Organization;
  projectId: string;
  ha: Member;
  hb: Member;
  a1: Member;
  b1: Member;
  b2: Member;
  teamB: string;
  team: (name: string, headUserId: string, parentId?: string | null) => Promise<string>;
  place: (userId: string, teamId: string | null) => Promise<void>;
  project: (action?: 'PUBLISH' | 'HOLD' | 'CLOSE' | null) => Promise<string>;
}

/** An organisation (code ABC) with an active project and two top-level teams: A (ha, a1) and B (hb, b1, b2). */
async function setup(label: string): Promise<Setup> {
  const admin = await api.signUp(label);
  const org = await api.createOrg(admin, unique(`${label} Co`), 'sample-small', 'ABC');
  const team = async (name: string, headUserId: string, parentId: string | null = null) => {
    const r = await api.call('POST', '/teams', { name, parentId, headUserId }, org.token);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    return r.body.team.id as string;
  };
  const place = async (userId: string, teamId: string | null) => {
    const r = await api.call('PUT', `/members/${userId}/team`, { teamId }, org.token);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  };
  const project = async (action: 'PUBLISH' | 'HOLD' | 'CLOSE' | null = 'PUBLISH') => {
    const r = await api.call('POST', '/projects', { name: unique('P'), startDate: '2026-01-01', ownerUserId: admin.id }, org.token);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    if (action) expect((await api.call('POST', `/projects/${r.body.project.id}/status`, { action }, org.token)).status).toBe(200);
    return r.body.project.id as string;
  };
  const [ha, hb, a1, b1, b2] = await Promise.all(['ha', 'hb', 'a1', 'b1', 'b2'].map((w) => api.addMember(org, `${label}-${w}`)));
  const teamA = await team('A', ha!.id);
  const teamB = await team('B', hb!.id);
  await place(a1!.id, teamA);
  await place(b1!.id, teamB);
  await place(b2!.id, teamB);
  return { admin, org, projectId: await project(), ha: ha!, hb: hb!, a1: a1!, b1: b1!, b2: b2!, teamB, team, place, project };
}

async function openTask(s: Setup, token: string, assigneeUserIds: string[], extra: Record<string, unknown> = {}, projectId = s.projectId) {
  const r = await api.call('POST', '/tasks', { projectId, title: 'Fix the report', details: 'Numbers are off', assigneeUserIds, ...extra }, token);
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.task.id as string;
}

async function ticketId(taskId: string, token: string, assigneeId: string): Promise<string> {
  const r = await api.call('GET', `/tasks/${taskId}`, undefined, token);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.tickets.find((t: any) => t.assignee.userId === assigneeId).id;
}

async function step(ticket: string, path: string, token: string, data?: object) {
  const r = await api.call('POST', `/tickets/${ticket}/${path}`, data ?? {}, token);
  expect(r.status, `${path}: ${JSON.stringify(r.body)}`).toBe(200);
}

/** Estimate (assignee) and approve the time (Requester) through the API. */
async function toHead(ticket: string, assignee: Member, requesterToken: string) {
  await step(ticket, 'estimate', assignee.orgToken, { hours: 4, minutes: 0 });
  await step(ticket, 'approve-time', requesterToken);
}

/** Log in and choose the organisation; Todo is the landing page (design T7). */
async function enter(page: Page, who: Account, org: Organization) {
  await logIn(page, who.email);
  await expect(page).toHaveURL(/\/organizations\/choose$/);
  await page.getByTestId(`choose-${org.name}`).click();
  await expect(page).toHaveURL(/\/todo$/);
}

/** The label of the setup project in the New task picker: code and name. */
async function projectLabel(s: Setup): Promise<string> {
  const p = (await api.call('GET', `/projects/${s.projectId}`, undefined, s.org.token)).body.project;
  return `${p.code} ${p.name}`;
}

async function openTaskPage(page: Page, taskId: string) {
  await page.goto(`/tasks/${taskId}`);
}

const ticketStatus = (page: Page, userId: string) => page.getByTestId(`ticket-status-${userId}`);

async function press(page: Page, action: string, userId: string) {
  await page.getByTestId(`act-${action}-${userId}`).click();
}

test.describe('REQ-005 Tasks and Tickets', { tag: '@REQ-005' }, () => {
  test('an employee opens a Task for two assignees', { tag: '@AC-1' }, async ({ page }) => {
    const s = await setup('r5ac1');
    await enter(page, s.a1, s.org);
    await page.getByTestId('task-new').click();
    await pick(page, page.getByTestId('new-task-project'), await projectLabel(s));
    await page.getByTestId('new-task-title').fill('Fix the report');
    await page.getByTestId('new-task-details').fill('Numbers are off');
    const assignees = page.getByTestId('new-task-assignees');
    await assignees.click();
    await page.getByRole('option', { name: new RegExp(s.b1.email) }).click();
    await page.getByRole('option', { name: new RegExp(s.b2.email) }).click();
    await page.keyboard.press('Escape');
    await page.getByTestId('new-task-submit').click();
    await expect(page).toHaveURL(/\/tasks\/[\w-]+$/);
    await expect(page.getByTestId('task-priority')).toHaveText(T.normal);
    await expect(page.getByTestId('task-requester')).toContainText('r5ac1-a1');
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.waitingEstimate);
    await expect(ticketStatus(page, s.b2.id)).toHaveText(T.waitingEstimate);
  });

  test('title and details are required', { tag: '@AC-2' }, async ({ page }) => {
    const s = await setup('r5ac2');
    await enter(page, s.a1, s.org);
    await page.getByTestId('task-new').click();
    await pick(page, page.getByTestId('new-task-project'), await projectLabel(s));
    await page.getByTestId('new-task-submit').click();
    await expect(page.getByTestId('new-task-title-error')).toHaveText(T.required);
    await expect(page.getByTestId('new-task-details-error')).toHaveText(T.required);
  });

  test('the due date must be in the future', { tag: '@AC-3' }, async ({ page }) => {
    const s = await setup('r5ac3');
    const past = new Date(Date.now() - 60 * 60_000).toISOString();
    const r = await api.call('POST', '/tasks', { projectId: s.projectId, title: 't', details: 'd', dueAt: past, assigneeUserIds: [s.b1.id] }, s.a1.orgToken);
    expect(r.status).toBe(400);
    expect(r.body.details.fields.dueAt).toBe('IN_PAST');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id], { dueAt: new Date(Date.now() + 5 * 60 * 60_000).toISOString() });
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    await expect(page.getByTestId('task-due')).not.toHaveText('—');
  });

  test('a project on hold or closed refuses new Tasks', { tag: '@AC-4' }, async ({ page }) => {
    const s = await setup('r5ac4');
    const onHold = await s.project('HOLD');
    const closed = await s.project('CLOSE');
    for (const projectId of [onHold, closed]) {
      const r = await api.call('POST', '/tasks', { projectId, title: 't', details: 'd', assigneeUserIds: [s.b1.id] }, s.a1.orgToken);
      expect(r.status).toBe(409);
      expect(r.body.code).toBe('PROJECT_NOT_OPEN_FOR_TASKS');
    }
    await enter(page, s.a1, s.org);
    await page.goto(`/projects/${onHold}`);
    await expect(page.getByTestId('detail-status')).toBeVisible();
    await expect(page.getByTestId('project-new-task')).toHaveCount(0);
  });

  test('the Requester or an inactive member cannot be an assignee', { tag: '@AC-5' }, async ({ page }) => {
    const s = await setup('r5ac5');
    const self = await api.call('POST', '/tasks', { projectId: s.projectId, title: 't', details: 'd', assigneeUserIds: [s.a1.id] }, s.a1.orgToken);
    expect(self.body.code).toBe('ASSIGNEE_IS_REQUESTER');
    const gone = await api.addMember(s.org, 'r5ac5-gone');
    expect((await api.call('POST', `/members/${gone.id}/inactivate`, undefined, s.org.token)).status).toBe(200);
    const inactive = await api.call('POST', '/tasks', { projectId: s.projectId, title: 't', details: 'd', assigneeUserIds: [gone.id] }, s.a1.orgToken);
    expect(inactive.body.code).toBe('ASSIGNEE_NOT_ACTIVE');
    await enter(page, s.a1, s.org);
    await page.getByTestId('task-new').click();
    await page.getByTestId('new-task-assignees').click();
    await expect(page.getByRole('option', { name: new RegExp(s.b1.email) })).toBeVisible();
    await expect(page.getByRole('option', { name: new RegExp(s.a1.email) })).toHaveCount(0);
    await expect(page.getByRole('option', { name: new RegExp(gone.email) })).toHaveCount(0);
  });

  test('the Requester edits before anyone estimates, not after', { tag: '@AC-6' }, async ({ page }) => {
    const s = await setup('r5ac6');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id, s.b2.id]);
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    await page.getByTestId('task-edit').click();
    await page.getByTestId('edit-task-title').fill('Fix the monthly report');
    await page.getByTestId('edit-task-save').click();
    await expect(page.getByTestId('task-title')).toHaveText('Fix the monthly report');
    await expect(page.getByTestId('task-history')).toContainText(T.edited);
    await step(await ticketId(id, s.a1.orgToken, s.b1.id), 'estimate', s.b1.orgToken, { hours: 2, minutes: 0 });
    await page.reload();
    await expect(page.getByTestId('task-title')).toBeVisible();
    await expect(page.getByTestId('task-edit')).toHaveCount(0);
  });

  test('an estimate accepts the work; invalid estimates are refused', { tag: '@AC-7' }, async ({ page }) => {
    const s = await setup('r5ac7');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    for (const bad of [{ hours: 1.5, minutes: 0 }, { hours: 0, minutes: 0 }]) {
      expect((await api.call('POST', `/tickets/${t}/estimate`, bad, s.b1.orgToken)).body.code).toBe('ESTIMATE_INVALID');
    }
    await enter(page, s.b1, s.org);
    await openTaskPage(page, id);
    await press(page, 'ESTIMATE', s.b1.id);
    await page.getByTestId('step-hours').fill('0');
    await page.getByTestId('step-minutes').fill('70');
    await page.getByTestId('step-submit').click();
    await expect(page.getByTestId('step-error')).toHaveText(T.estimateInvalid);
    await page.getByTestId('step-hours').fill('12');
    await page.getByTestId('step-minutes').fill('30');
    await page.getByTestId('step-submit').click();
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.waitingRequester);
    await expect(page.getByTestId(`ticket-estimate-${s.b1.id}`)).toHaveText('12 ชม. 30 นาที');
  });

  test('rejecting needs a reason; the Requester sees it', { tag: '@AC-8' }, async ({ page, browser }) => {
    const s = await setup('r5ac8');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    await enter(page, s.b1, s.org);
    await openTaskPage(page, id);
    await press(page, 'REJECT', s.b1.id);
    await page.getByTestId('step-submit').click();
    await expect(page.getByTestId('step-error')).toHaveText(T.reasonRequired);
    await page.getByTestId('step-reason').fill('Busy with the audit');
    await page.getByTestId('step-submit').click();
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.rejected);
    const requester = await (await browser.newContext()).newPage();
    await enter(requester, s.a1, s.org);
    await openTaskPage(requester, id);
    await expect(requester.getByTestId(`ticket-reason-${s.b1.id}`)).toContainText('Busy with the audit');
  });

  test('declined time goes on Hold and comes back with a new estimate', { tag: '@AC-9' }, async ({ page, browser }) => {
    const s = await setup('r5ac9');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    await step(await ticketId(id, s.a1.orgToken, s.b1.id), 'estimate', s.b1.orgToken, { hours: 20, minutes: 0 });
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    await press(page, 'DECLINE_TIME', s.b1.id);
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.hold);
    const assignee = await (await browser.newContext()).newPage();
    await enter(assignee, s.b1, s.org);
    await openTaskPage(assignee, id);
    await press(assignee, 'ESTIMATE', s.b1.id);
    await assignee.getByTestId('step-hours').fill('8');
    await assignee.getByTestId('step-minutes').fill('0');
    await assignee.getByTestId('step-submit').click();
    await expect(ticketStatus(assignee, s.b1.id)).toHaveText(T.waitingRequester);
  });

  test("only the head of the assignee's team approves", { tag: '@AC-10' }, async ({ page, browser }) => {
    const s = await setup('r5ac10');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    await toHead(await ticketId(id, s.a1.orgToken, s.b1.id), s.b1, s.a1.orgToken);
    await enter(page, s.ha, s.org);
    await openTaskPage(page, id);
    await expect(page.getByTestId('task-not-found')).toHaveText(T.notFound);
    const head = await (await browser.newContext()).newPage();
    await enter(head, s.hb, s.org);
    await openTaskPage(head, id);
    await expect(ticketStatus(head, s.b1.id)).toHaveText(T.waitingHead);
    await press(head, 'HEAD_APPROVE', s.b1.id);
    await expect(ticketStatus(head, s.b1.id)).toHaveText(T.waitingStart);
  });

  test('a direct head as Requester skips the head step', { tag: '@AC-11' }, async ({ page }) => {
    const s = await setup('r5ac11');
    const id = await openTask(s, s.hb.orgToken, [s.b1.id]);
    await step(await ticketId(id, s.hb.orgToken, s.b1.id), 'estimate', s.b1.orgToken, { hours: 3, minutes: 0 });
    await enter(page, s.hb, s.org);
    await openTaskPage(page, id);
    await press(page, 'APPROVE_TIME', s.b1.id);
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.waitingStart);
    await expect(page.getByTestId('task-history')).toContainText(T.headSkipped);
  });

  test('a head further up does not skip the direct head', { tag: '@AC-12' }, async ({ page }) => {
    const s = await setup('r5ac12');
    const [somchai, somying, n1] = await Promise.all(['somchai', 'somying', 'n1'].map((w) => api.addMember(s.org, `r5ac12-${w}`)));
    const sales = await s.team('Sales', somchai!.id);
    const north = await s.team('Sales North', somying!.id, sales);
    await s.place(n1!.id, north);
    const id = await openTask(s, somchai!.orgToken, [n1!.id]);
    await step(await ticketId(id, somchai!.orgToken, n1!.id), 'estimate', n1!.orgToken, { hours: 3, minutes: 0 });
    await enter(page, somchai!, s.org);
    await openTaskPage(page, id);
    await press(page, 'APPROVE_TIME', n1!.id);
    await expect(ticketStatus(page, n1!.id)).toHaveText(T.waitingHead);
    await expect(page.getByTestId(`act-HEAD_APPROVE-${n1!.id}`)).toHaveCount(0);
    const r = await api.call('GET', `/tasks/${id}`, undefined, somying!.orgToken);
    expect(r.body.tickets[0].actions).toContain('HEAD_APPROVE');
  });

  test('the first executive decides', { tag: '@AC-13' }, async ({ page }) => {
    const s = await setup('r5ac13');
    const e1 = await api.addMember(s.org, 'r5ac13-e1', { executive: true });
    const e2 = await api.addMember(s.org, 'r5ac13-e2', { executive: true });
    const id = await openTask(s, s.a1.orgToken, [s.hb.id]); // hb heads a top-level team: the executives decide
    const t = await ticketId(id, s.a1.orgToken, s.hb.id);
    await toHead(t, s.hb, s.a1.orgToken);
    await enter(page, e1, s.org);
    await openTaskPage(page, id);
    await press(page, 'HEAD_APPROVE', s.hb.id);
    await expect(ticketStatus(page, s.hb.id)).toHaveText(T.waitingStart);
    const second = await api.call('POST', `/tickets/${t}/head-decline`, {}, e2.orgToken);
    expect(second.status).toBe(409);
  });

  test('after a move the new head approves', { tag: '@AC-14' }, async ({ page, browser }) => {
    const s = await setup('r5ac14');
    const hc = await api.addMember(s.org, 'r5ac14-hc');
    const teamC = await s.team('C', hc.id);
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    await toHead(t, s.b1, s.a1.orgToken);
    await s.place(s.b1.id, teamC);
    await enter(page, s.hb, s.org);
    await expect(page.getByTestId(`row-${t}`)).toHaveCount(0);
    const head = await (await browser.newContext()).newPage();
    await enter(head, hc, s.org);
    await head.getByTestId(`open-${t}`).click();
    await press(head, 'HEAD_APPROVE', s.b1.id);
    await expect(ticketStatus(head, s.b1.id)).toHaveText(T.waitingStart);
  });

  test('a sent-back Ticket is resent and needs a new estimate', { tag: '@AC-15' }, async ({ page, browser }) => {
    const s = await setup('r5ac15');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    await toHead(await ticketId(id, s.a1.orgToken, s.b1.id), s.b1, s.a1.orgToken);
    await enter(page, s.hb, s.org);
    await openTaskPage(page, id);
    await press(page, 'HEAD_DECLINE', s.b1.id);
    await page.getByTestId('step-reason').fill('Team is full this week');
    await page.getByTestId('step-submit').click();
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.sentBack);
    const requester = await (await browser.newContext()).newPage();
    await enter(requester, s.a1, s.org);
    await openTaskPage(requester, id);
    await expect(requester.getByTestId(`ticket-reason-${s.b1.id}`)).toContainText('Team is full this week');
    await press(requester, 'RESEND', s.b1.id);
    await requester.getByTestId('step-details').fill('Only the summary sheet');
    await requester.getByTestId('step-submit').click();
    await expect(ticketStatus(requester, s.b1.id)).toHaveText(T.waitingEstimate);
    await expect(requester.getByTestId(`ticket-estimate-${s.b1.id}`)).toHaveText('—');
  });

  test('a rejected Ticket goes to a new assignee', { tag: '@AC-16' }, async ({ page }) => {
    const s = await setup('r5ac16');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    await step(await ticketId(id, s.a1.orgToken, s.b1.id), 'reject', s.b1.orgToken, { reason: 'Not my area' });
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    await press(page, 'REASSIGN', s.b1.id);
    await pick(page, page.getByTestId('step-assignee'), `r5ac16-b2 (${s.b2.email})`);
    await page.getByTestId('step-submit').click();
    await expect(ticketStatus(page, s.b2.id)).toHaveText(T.waitingEstimate);
  });

  test('the Requester cancels at any step; the history records it', { tag: '@AC-17' }, async ({ page }) => {
    const s = await setup('r5ac17');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    await toHead(t, s.b1, s.a1.orgToken);
    await step(t, 'head-approve', s.hb.orgToken);
    await enter(page, s.a1, s.org);
    await openTaskPage(page, id);
    await press(page, 'CANCEL', s.b1.id);
    await expect(page.getByTestId('step-cancel-confirm')).toBeVisible();
    await page.getByTestId('step-submit').click();
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.cancelled);
    await expect(page.getByTestId('task-history')).toContainText(T.cancelled);
  });

  test('the Task status follows its three Tickets', { tag: '@AC-18' }, async ({ page }) => {
    const s = await setup('r5ac18');
    const b3 = await api.addMember(s.org, 'r5ac18-b3');
    await s.place(b3.id, s.teamB);
    const id = await openTask(s, s.a1.orgToken, [s.b1.id, s.b2.id, b3.id]);
    const [t1, t2, t3] = await Promise.all([s.b1, s.b2, b3].map((m) => ticketId(id, s.a1.orgToken, m.id)));
    await enter(page, s.a1, s.org);
    const status = async (text: string) => {
      await openTaskPage(page, id);
      await expect(page.getByTestId('task-status')).toHaveText(text);
    };
    await toHead(t1!, s.b1, s.a1.orgToken);
    await status(T.pending);
    await toHead(t2!, s.b2, s.a1.orgToken);
    await toHead(t3!, b3, s.a1.orgToken);
    await status(T.waitingApproval);
    await step(t1!, 'head-approve', s.hb.orgToken);
    await status(T.inProgress);
    for (const t of [t1!, t2!, t3!]) await step(t, 'cancel', s.a1.orgToken);
    await status(T.cancelled);
  });

  test('closing a project warns first, then cancels open Tickets', { tag: '@AC-19' }, async ({ page }) => {
    const s = await setup('r5ac19');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    await enter(page, s.admin, s.org);
    await page.goto(`/projects/${s.projectId}`);
    await page.getByTestId('action-CLOSE').click();
    await expect(page.getByTestId('close-warning')).toContainText('1 ใบ');
    await page.getByTestId('close-warning-confirm').click();
    await expect(page.getByTestId('detail-status')).toHaveText('ปิดแล้ว');
    // the Tickets are cancelled when the event is delivered (design T2): poll the API
    await expect.poll(async () => (await api.call('GET', `/tasks/${id}`, undefined, s.a1.orgToken)).body.task.status, { timeout: 15_000 }).toBe('CANCELLED');
    const r = await api.call('GET', `/tasks/${id}`, undefined, s.a1.orgToken);
    expect(r.body.history.some((h: any) => h.action === 'CANCELLED_BY_PROJECT_CLOSE')).toBe(true);
  });

  test('another organisation cannot read or change a Task', { tag: '@AC-20' }, async () => {
    const a = await setup('r5ac20a');
    const b = await setup('r5ac20b');
    const id = await openTask(a, a.a1.orgToken, [a.b1.id]);
    const t = await ticketId(id, a.a1.orgToken, a.b1.id);
    expect((await api.call('GET', `/tasks/${id}`, undefined, b.org.token)).status).toBe(404);
    expect((await api.call('POST', `/tickets/${t}/cancel`, {}, b.org.token)).status).toBe(404);
  });

  test('resending with an edit makes a new revision and leaves other Tickets alone', { tag: '@AC-21' }, async ({ page }) => {
    const s = await setup('r5ac21');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id, s.b2.id]);
    const kob = await ticketId(id, s.a1.orgToken, s.b1.id);
    const khai = await ticketId(id, s.a1.orgToken, s.b2.id);
    await toHead(kob, s.b1, s.a1.orgToken);
    await step(kob, 'head-approve', s.hb.orgToken);
    await step(kob, 'start', s.b1.orgToken); // REQ-005 v5 BR-16
    await step(khai, 'reject', s.b2.orgToken, { reason: 'Unclear' });
    await step(khai, 'resend', s.a1.orgToken, { details: 'Clearer details' });
    await enter(page, s.b1, s.org);
    await openTaskPage(page, id);
    await expect(page.getByTestId('task-revision')).toContainText('2');
    await expect(ticketStatus(page, s.b1.id)).toHaveText(T.inProgress);
    await expect(ticketStatus(page, s.b2.id)).toHaveText(T.waitingEstimate);
    await expect(page.getByTestId(`ticket-newer-${s.b1.id}`)).toHaveText(T.newerRevision);
    await page.getByTestId('revision-1').click();
    await expect(page.getByTestId('revision-details')).toHaveText('Numbers are off');
  });

  test('a Ticket moves between Todo and Follow up as it goes', { tag: '@AC-22' }, async ({ browser }) => {
    test.slow(); // three people, five steps, two lists each: about 30 page loads
    const s = await setup('r5ac22');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    const pages = {
      r: await (await browser.newContext()).newPage(),
      kob: await (await browser.newContext()).newPage(),
      head: await (await browser.newContext()).newPage(),
    };
    await enter(pages.r, s.a1, s.org);
    await enter(pages.kob, s.b1, s.org);
    await enter(pages.head, s.hb, s.org);
    const expectLists = async (todo: (keyof typeof pages)[], follow: (keyof typeof pages)[]) => {
      for (const who of Object.keys(pages) as (keyof typeof pages)[]) {
        const p = pages[who];
        await p.goto('/todo');
        await expect(p.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(p.getByTestId(`row-${t}`), `${who} todo`).toHaveCount(todo.includes(who) ? 1 : 0);
        await p.goto('/follow-up');
        await expect(p.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(p.getByTestId(`row-${t}`), `${who} follow up`).toHaveCount(follow.includes(who) ? 1 : 0);
      }
    };
    await expectLists(['kob'], ['r']);
    await step(t, 'estimate', s.b1.orgToken, { hours: 3, minutes: 0 });
    await expectLists(['r'], ['kob']);
    await step(t, 'approve-time', s.a1.orgToken);
    await expectLists(['head'], ['r', 'kob']);
    await step(t, 'head-approve', s.hb.orgToken);
    await expectLists(['kob'], ['r', 'head']);
    await step(t, 'cancel', s.a1.orgToken);
    await expectLists([], []);
  });

  test("rejected and sent back are in the Requester's Todo; Hold is in the assignee's", { tag: '@AC-23' }, async ({ page, browser }) => {
    const s = await setup('r5ac23');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id, s.b2.id]);
    const t1 = await ticketId(id, s.a1.orgToken, s.b1.id);
    const t2 = await ticketId(id, s.a1.orgToken, s.b2.id);
    await step(t1, 'reject', s.b1.orgToken, { reason: 'No' });
    await toHead(t2, s.b2, s.a1.orgToken);
    await step(t2, 'head-decline', s.hb.orgToken);
    await enter(page, s.a1, s.org);
    await expect(page.getByTestId(`status-${t1}`)).toHaveText(T.rejected);
    await expect(page.getByTestId(`status-${t2}`)).toHaveText(T.sentBack);
    await step(t2, 'resend', s.a1.orgToken);
    await step(t2, 'estimate', s.b2.orgToken, { hours: 9, minutes: 0 });
    await step(t2, 'decline-time', s.a1.orgToken);
    const assignee = await (await browser.newContext()).newPage();
    await enter(assignee, s.b2, s.org);
    await expect(assignee.getByTestId(`status-${t2}`)).toHaveText(T.hold);
  });

  test('others cannot open the Task; a replaced assignee can only read it', { tag: '@AC-24' }, async ({ page, browser }) => {
    const s = await setup('r5ac24');
    const other = await api.addMember(s.org, 'r5ac24-other');
    const id = await openTask(s, s.a1.orgToken, [s.b1.id]);
    const t = await ticketId(id, s.a1.orgToken, s.b1.id);
    for (const who of [other, s.admin]) {
      const p = await (await browser.newContext()).newPage();
      await enter(p, who, s.org);
      await openTaskPage(p, id);
      await expect(p.getByTestId('task-not-found')).toHaveText(T.notFound);
    }
    await step(t, 'reject', s.b1.orgToken, { reason: 'No time' });
    await step(t, 'reassign', s.a1.orgToken, { userId: s.b2.id });
    await enter(page, s.b1, s.org);
    await openTaskPage(page, id);
    await expect(page.getByTestId('task-title')).toBeVisible();
    await expect(page.locator('[data-testid^="act-"]')).toHaveCount(0);
  });
});
