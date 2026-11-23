import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canEditTask, checkAssignees, checkTaskFields, estimateMinutes, isOpenTask, listFor, taskStatus, transition, type TicketStatus } from './tasks.ts';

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
  assert.equal(transition('WAITING_REQUESTER', 'APPROVE_TIME', true), 'IN_PROGRESS');
  assert.equal(transition('WAITING_REQUESTER', 'APPROVE_TIME', false), 'WAITING_HEAD');
  assert.equal(transition('WAITING_HEAD', 'HEAD_APPROVE'), 'IN_PROGRESS');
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
  assert.equal(taskStatus(['DONE', 'CANCELLED']), 'DONE');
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
