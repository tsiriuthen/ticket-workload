import { test } from 'node:test';
import assert from 'node:assert/strict';
import { turnOf } from '../../tasks/contracts.ts';
import { headRecipients, keepSince, stepTarget, type StepFacts } from './recipients.ts';

const base: StepFacts = { to: 'WAITING_ESTIMATE', assigneeUserId: 'kob', requesterUserId: 'req', transferToUserId: null, actorUserId: 'req', taskAllDone: false };
const at = (to: string, actorUserId: string, extra: Partial<StepFacts> = {}) => stepTarget({ ...base, to, actorUserId, ...extra }, turnOf);

test('[REQ-008][AC-1] a new Ticket tells its assignee', () => {
  assert.deepEqual(at('WAITING_ESTIMATE', 'req'), { kind: 'USERS', type: 'TICKET_STEP', userIds: ['kob'] });
});

test('[REQ-008][AC-2] an estimate tells the Requester; the approved time goes to the head', () => {
  assert.deepEqual(at('WAITING_REQUESTER', 'kob'), { kind: 'USERS', type: 'TICKET_STEP', userIds: ['req'] });
  assert.deepEqual(at('WAITING_HEAD', 'req'), { kind: 'HEAD' });
});

test('[REQ-008][AC-3] a submit tells the Requester; Recheck tells the assignee', () => {
  assert.deepEqual(at('SUBMITTED', 'kob'), { kind: 'USERS', type: 'TICKET_STEP', userIds: ['req'] });
  assert.deepEqual(at('RECHECK', 'req'), { kind: 'USERS', type: 'TICKET_STEP', userIds: ['kob'] });
});

test('[REQ-008][AC-4] a transfer request tells the person asked', () => {
  assert.deepEqual(at('WAITING_TRANSFER', 'kob', { transferToUserId: 'khai' }), { kind: 'USERS', type: 'TICKET_STEP', userIds: ['khai'] });
});

test('[REQ-008][AC-6] the actor is never told about their own step', () => {
  assert.deepEqual(at('WAITING_ESTIMATE', 'kob', { requesterUserId: 'kob' }), { kind: 'NONE' }); // assigned to themself
  assert.deepEqual(at('IN_PROGRESS', 'kob'), { kind: 'NONE' }); // starting work
  assert.deepEqual(headRecipients({ kind: 'USER', userId: 'head' }, [], 'head', 'kob'), []);
});

test('[REQ-008][AC-6] when the head is the executives, every executive but the actor and the assignee', () => {
  assert.deepEqual(headRecipients({ kind: 'EXECUTIVES' }, ['ex1', 'ex2', 'kob', 'ex1'], 'ex2', 'kob'), ['ex1']);
});

test('[REQ-008][AC-5] a cancelled step tells nobody through the step rule (the cancel event does)', () => {
  assert.deepEqual(at('CANCELLED', 'req'), { kind: 'NONE' });
});

test('[REQ-008] the last done Ticket tells the Requester the Task is ready for Mark as Done', () => {
  assert.deepEqual(at('DONE', 'req', { taskAllDone: true }), { kind: 'NONE' }); // the Requester pressed Done
  assert.deepEqual(at('DONE', 'kob', { taskAllDone: true }), { kind: 'USERS', type: 'TASK_ALL_DONE', userIds: ['req'] });
  assert.deepEqual(at('DONE', 'kob', { taskAllDone: false }), { kind: 'NONE' });
});

test('[REQ-008][AC-15] notifications are kept 30 days', () => {
  const now = new Date('2026-11-24T00:00:00Z');
  assert.equal(keepSince(now).toISOString(), '2026-10-25T00:00:00.000Z');
});
