import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ACTIONS, canAddTickets, canEditTask, checkAssignees, checkTaskFields, checkText, estimateMinutes, isLive, isOpenTask, listFor, MAX_SOLUTION_LENGTH, taskStatus, transition, type TicketStatus } from './tasks.ts';

const now = new Date('2026-11-24T03:00:00Z'); // 10:00 in Bangkok

test('[REQ-005][AC-1] priority defaults to normal and the due date is optional', () => {
  const { fields, problems } = checkTaskFields({ title: ' Fix the report ', details: 'Numbers are off' }, true, now);
  assert.deepEqual(problems, {});
  assert.equal(fields.title, 'Fix the report');
  assert.equal(fields.priority, 'NORMAL');
  assert.equal(fields.dueAt, undefined);
});

test('[REQ-005][AC-2] title and details are required', () => {
  const { problems } = checkTaskFields({ title: '  ', details: '' }, true, now);
  assert.deepEqual(problems, { title: 'REQUIRED', details: 'REQUIRED' });
});

test('[REQ-005][AC-3] the due date must be later than now, today included', () => {
  assert.equal(checkTaskFields({ title: 't', details: 'd', dueAt: '2026-11-24T02:00:00Z' }, true, now).problems.dueAt, 'IN_PAST');
  const later = checkTaskFields({ title: 't', details: 'd', dueAt: '2026-11-24T08:00:00Z' }, true, now);
  assert.deepEqual(later.problems, {});
  assert.equal(later.fields.dueAt?.toISOString(), '2026-11-24T08:00:00.000Z');
});

test('[REQ-005][AC-5] the Requester cannot be an assignee; at least one, no duplicates', () => {
  assert.equal(checkAssignees(['r', 'a'], 'r'), 'ASSIGNEE_IS_REQUESTER');
  assert.equal(checkAssignees([], 'r'), 'ASSIGNEE_REQUIRED');
  assert.equal(checkAssignees(['a', 'a'], 'r'), 'ASSIGNEE_DUPLICATE');
  assert.equal(checkAssignees(['a', 'b'], 'r'), null);
});

test('[REQ-005][AC-6] the plain edit is open only before anyone estimates', () => {
  assert.equal(canEditTask([{ status: 'WAITING_ESTIMATE', everEstimated: false }, { status: 'WAITING_ESTIMATE', everEstimated: false }]), true);
  assert.equal(canEditTask([{ status: 'WAITING_REQUESTER', everEstimated: true }, { status: 'WAITING_ESTIMATE', everEstimated: false }]), false);
  // sent back and resent: waiting for estimate again, but it was estimated before
  assert.equal(canEditTask([{ status: 'WAITING_ESTIMATE', everEstimated: true }]), false);
});

test('[REQ-005][AC-7] an estimate is whole hours and minutes 0–59 with a total above zero', () => {
  assert.deepEqual(estimateMinutes(12, 30), { ok: true, minutes: 750 });
  assert.deepEqual(estimateMinutes(1.5, 0), { ok: false });
  assert.deepEqual(estimateMinutes(0, 70), { ok: false });
  assert.deepEqual(estimateMinutes(0, 0), { ok: false });
  assert.deepEqual(estimateMinutes(200, 0), { ok: true, minutes: 12_000 }); // no maximum
  assert.equal(transition('WAITING_ESTIMATE', 'ESTIMATE'), 'WAITING_REQUESTER');
});

test('[REQ-005][AC-8] only a Ticket waiting for estimate can be rejected', () => {
  assert.equal(transition('WAITING_ESTIMATE', 'REJECT'), 'REJECTED');
  assert.equal(transition('HOLD', 'REJECT'), null); // design S4
});

test('[REQ-005][AC-9] declined time goes on Hold; a new estimate waits for the Requester again', () => {
  assert.equal(transition('WAITING_REQUESTER', 'DECLINE_TIME'), 'HOLD');
  assert.equal(transition('HOLD', 'ESTIMATE'), 'WAITING_REQUESTER');
});

test('[REQ-005][AC-11][AC-12] approving the time skips the head step only for the direct head', () => {
  assert.equal(transition('WAITING_REQUESTER', 'APPROVE_TIME', true), 'WAITING_START'); // REQ-005 v5 BR-16
  assert.equal(transition('WAITING_REQUESTER', 'APPROVE_TIME', false), 'WAITING_HEAD');
  assert.equal(transition('WAITING_HEAD', 'HEAD_APPROVE'), 'WAITING_START');
});

test('[REQ-005][AC-13] a decided Ticket cannot be decided again', () => {
  assert.equal(transition('IN_PROGRESS', 'HEAD_APPROVE'), null);
  assert.equal(transition('IN_PROGRESS', 'HEAD_DECLINE'), null);
});

test('[REQ-005][AC-15][AC-16] send back, then resend or reassign to waiting for estimate', () => {
  assert.equal(transition('WAITING_HEAD', 'HEAD_DECLINE'), 'SENT_BACK');
  assert.equal(transition('SENT_BACK', 'RESEND'), 'WAITING_ESTIMATE');
  assert.equal(transition('REJECTED', 'REASSIGN'), 'WAITING_ESTIMATE');
  assert.equal(transition('IN_PROGRESS', 'REASSIGN'), null);
});

test('[REQ-005][AC-17] cancel works from every step before done, once', () => {
  const steps: TicketStatus[] = ['WAITING_ESTIMATE', 'REJECTED', 'WAITING_REQUESTER', 'HOLD', 'WAITING_HEAD', 'SENT_BACK', 'IN_PROGRESS'];
  for (const s of steps) assert.equal(transition(s, 'CANCEL'), 'CANCELLED', s);
  assert.equal(transition('CANCELLED', 'CANCEL'), null);
});

test('[REQ-005][AC-18] the Task status follows its Tickets', () => {
  assert.equal(taskStatus(['IN_PROGRESS', 'WAITING_ESTIMATE', 'WAITING_ESTIMATE']), 'IN_PROGRESS');
  assert.equal(taskStatus(['WAITING_HEAD', 'WAITING_HEAD', 'WAITING_HEAD']), 'WAITING_APPROVAL');
  assert.equal(taskStatus(['WAITING_HEAD', 'WAITING_HEAD', 'CANCELLED']), 'WAITING_APPROVAL');
  assert.equal(taskStatus(['WAITING_HEAD', 'WAITING_REQUESTER']), 'WAITING_APPROVAL');
  assert.equal(taskStatus(['WAITING_HEAD', 'WAITING_ESTIMATE']), 'PENDING');
  assert.equal(taskStatus(['CANCELLED', 'CANCELLED', 'CANCELLED']), 'CANCELLED');
  assert.equal(taskStatus(['WAITING_START', 'WAITING_ESTIMATE', 'WAITING_ESTIMATE']), 'IN_PROGRESS'); // v5
  assert.equal(isOpenTask(['CANCELLED', 'HOLD']), true);
  assert.equal(isOpenTask(['CANCELLED']), false);
});

test('[REQ-005][AC-22] a Ticket moves between Todo and Follow up as it goes', () => {
  const base = { requesterUserId: 'r', assigneeUserId: 'kob', decidedHeads: [] as string[] };
  const at = (status: TicketStatus, decidedHeads: string[] = []) => ({ ...base, status, decidedHeads });
  assert.equal(listFor(at('WAITING_ESTIMATE'), 'kob', false), 'TODO');
  assert.equal(listFor(at('WAITING_ESTIMATE'), 'r', false), 'FOLLOW_UP');
  assert.equal(listFor(at('WAITING_ESTIMATE'), 'head', true), null); // the head is not involved yet
  assert.equal(listFor(at('WAITING_REQUESTER'), 'r', false), 'TODO');
  assert.equal(listFor(at('WAITING_REQUESTER'), 'kob', false), 'FOLLOW_UP');
  assert.equal(listFor(at('WAITING_HEAD'), 'head', true), 'TODO');
  assert.equal(listFor(at('WAITING_HEAD'), 'r', false), 'FOLLOW_UP');
  assert.equal(listFor(at('WAITING_HEAD'), 'kob', false), 'FOLLOW_UP');
  assert.equal(listFor(at('IN_PROGRESS', ['head']), 'kob', false), 'TODO');
  assert.equal(listFor(at('IN_PROGRESS', ['head']), 'head', true), 'FOLLOW_UP');
  assert.equal(listFor(at('IN_PROGRESS', ['head']), 'r', false), 'FOLLOW_UP');
  for (const u of ['r', 'kob', 'head']) assert.equal(listFor(at('CANCELLED', ['head']), u, u === 'head'), null);
});

test('[REQ-005][AC-23] rejected and sent back are the Requester\'s Todo; Hold is the assignee\'s', () => {
  const t = (status: TicketStatus) => ({ status, requesterUserId: 'r', assigneeUserId: 'a', decidedHeads: [] });
  assert.equal(listFor(t('REJECTED'), 'r', false), 'TODO');
  assert.equal(listFor(t('SENT_BACK'), 'r', false), 'TODO');
  assert.equal(listFor(t('HOLD'), 'a', false), 'TODO');
});

// REQ-006 (and REQ-005 v5)

test('[REQ-006][AC-1][AC-2] approval leads to waiting to start; Start makes it in progress', () => {
  assert.equal(transition('WAITING_HEAD', 'HEAD_APPROVE'), 'WAITING_START');
  assert.equal(transition('WAITING_REQUESTER', 'APPROVE_TIME', true), 'WAITING_START');
  assert.equal(transition('WAITING_START', 'START'), 'IN_PROGRESS');
  assert.equal(transition('IN_PROGRESS', 'START'), null);
});

test('[REQ-006][AC-3] a solution is 1 to 500 characters; only an in-progress Ticket is submitted', () => {
  assert.deepEqual(checkText('  ', MAX_SOLUTION_LENGTH), { ok: false, problem: 'REQUIRED' });
  assert.deepEqual(checkText('x'.repeat(501), MAX_SOLUTION_LENGTH), { ok: false, problem: 'TOO_LONG' });
  assert.deepEqual(checkText(' Fixed the query ', MAX_SOLUTION_LENGTH), { ok: true, text: 'Fixed the query' });
  assert.equal(transition('IN_PROGRESS', 'SUBMIT'), 'SUBMITTED');
  assert.equal(transition('WAITING_START', 'SUBMIT'), null);
});

test('[REQ-006][AC-4][AC-5][AC-6] accept → done; return → Recheck; restart → in progress, again and again', () => {
  assert.equal(transition('SUBMITTED', 'ACCEPT'), 'DONE');
  assert.equal(transition('SUBMITTED', 'RETURN'), 'RECHECK');
  assert.equal(transition('RECHECK', 'RESTART'), 'IN_PROGRESS');
  assert.equal(transition('IN_PROGRESS', 'SUBMIT'), 'SUBMITTED'); // round 2
});

test('[REQ-006][AC-7] a done Ticket accepts no step', () => {
  for (const a of ALL_ACTIONS) assert.equal(transition('DONE', a), null, a);
  assert.equal(isLive('DONE'), false);
  assert.equal(isLive('RECHECK'), true);
});

test('[REQ-006][AC-8][AC-9][AC-10] transfer: accepted step, declined or cancelled goes back', () => {
  assert.equal(transition('IN_PROGRESS', 'REQUEST_TRANSFER'), 'WAITING_TRANSFER');
  assert.equal(transition('WAITING_TRANSFER', 'ACCEPT_TRANSFER', false, 'IN_PROGRESS'), 'WAITING_START');
  assert.equal(transition('WAITING_TRANSFER', 'ACCEPT_TRANSFER', false, 'WAITING_START'), 'WAITING_START');
  assert.equal(transition('WAITING_TRANSFER', 'ACCEPT_TRANSFER', false, 'WAITING_ESTIMATE'), 'WAITING_ESTIMATE');
  assert.equal(transition('WAITING_TRANSFER', 'ACCEPT_TRANSFER', false, 'RECHECK'), 'RECHECK');
  assert.equal(transition('WAITING_TRANSFER', 'DECLINE_TRANSFER', false, 'IN_PROGRESS'), 'IN_PROGRESS');
  assert.equal(transition('WAITING_TRANSFER', 'CANCEL_TRANSFER', false, 'RECHECK'), 'RECHECK');
});

test('[REQ-006][AC-12] only waiting for estimate, waiting to start, in progress and Recheck can be transferred', () => {
  for (const s of ['WAITING_ESTIMATE', 'WAITING_START', 'IN_PROGRESS', 'RECHECK'] as const) assert.equal(transition(s, 'REQUEST_TRANSFER'), 'WAITING_TRANSFER', s);
  for (const s of ['WAITING_REQUESTER', 'SUBMITTED', 'WAITING_HEAD', 'HOLD'] as const) assert.equal(transition(s, 'REQUEST_TRANSFER'), null, s);
});

test('[REQ-006][AC-13] Tickets are added while the Task is neither done nor cancelled', () => {
  assert.equal(canAddTickets(['DONE', 'IN_PROGRESS'], false), true);
  assert.equal(canAddTickets(['DONE', 'DONE'], false), true); // all work done, not marked yet
  assert.equal(canAddTickets(['DONE'], true), false);
  assert.equal(canAddTickets(['CANCELLED'], false), false);
});

test('[REQ-006][AC-14] Task status with done, submitted, Recheck and Mark as Done', () => {
  assert.equal(taskStatus(['DONE', 'SUBMITTED', 'RECHECK']), 'IN_PROGRESS');
  assert.equal(taskStatus(['DONE', 'WAITING_HEAD', 'WAITING_HEAD']), 'WAITING_APPROVAL');
  assert.equal(taskStatus(['DONE', 'DONE', 'CANCELLED']), 'ALL_DONE');
  assert.equal(taskStatus(['DONE', 'DONE', 'CANCELLED'], true), 'DONE');
  assert.equal(taskStatus(['WAITING_TRANSFER', 'WAITING_HEAD']), 'PENDING');
  assert.equal(isOpenTask(['DONE'], false), true);
  assert.equal(isOpenTask(['DONE'], true), false);
});

test('[REQ-006][AC-15] the new steps can be cancelled; done cannot', () => {
  for (const s of ['WAITING_START', 'SUBMITTED', 'RECHECK', 'WAITING_TRANSFER'] as const) assert.equal(transition(s, 'CANCEL'), 'CANCELLED', s);
  assert.equal(transition('DONE', 'CANCEL'), null);
});

test('[REQ-006][AC-16] Todo and Follow up for the new steps', () => {
  const t = (status: TicketStatus, transferToUserId: string | null = null) => ({ status, requesterUserId: 'r', assigneeUserId: 'a', decidedHeads: [], transferToUserId });
  assert.equal(listFor(t('WAITING_START'), 'a', false), 'TODO');
  assert.equal(listFor(t('SUBMITTED'), 'r', false), 'TODO');
  assert.equal(listFor(t('SUBMITTED'), 'a', false), 'FOLLOW_UP');
  assert.equal(listFor(t('RECHECK'), 'a', false), 'TODO');
  assert.equal(listFor(t('RECHECK'), 'r', false), 'FOLLOW_UP');
  assert.equal(listFor(t('WAITING_TRANSFER', 'k'), 'k', false), 'TODO');
  assert.equal(listFor(t('WAITING_TRANSFER', 'k'), 'a', false), 'FOLLOW_UP');
  assert.equal(listFor(t('WAITING_TRANSFER', 'k'), 'r', false), 'FOLLOW_UP');
  for (const u of ['r', 'a']) assert.equal(listFor(t('DONE'), u, false), null);
});
