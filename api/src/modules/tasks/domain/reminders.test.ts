import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bangkokDayStart, dueKinds, dueWindow, nextRemindAt, remindTarget } from './reminders.ts';

// Bangkok is UTC+7: 17:00 Bangkok is 10:00 UTC, 08:00 Bangkok is 01:00 UTC.
const bkk = (day: string, hhmm: string) => new Date(new Date(`${day}T${hhmm}:00Z`).getTime() - 7 * 3_600_000);

test('[REQ-008][AC-9] waiting for estimate reminds the assignee; in progress cannot be reminded', () => {
  assert.equal(remindTarget('WAITING_ESTIMATE'), 'ASSIGNEE');
  assert.equal(remindTarget('IN_PROGRESS'), null);
  assert.equal(remindTarget('SUBMITTED'), null);
});

test('[REQ-008][AC-10] waiting for head approval reminds the head', () => {
  assert.equal(remindTarget('WAITING_HEAD'), 'HEAD');
});

test('[REQ-008][AC-9] a Ticket is reminded again only after 24 hours', () => {
  const last = new Date('2026-11-24T03:00:00Z');
  assert.equal(nextRemindAt(null, last), null);
  assert.equal(nextRemindAt(last, new Date('2026-11-24T20:00:00Z'))?.toISOString(), '2026-11-25T03:00:00.000Z');
  assert.equal(nextRemindAt(last, new Date('2026-11-25T03:00:00Z')), null);
});

test('[REQ-008][AC-14] due today 17:00: reminded from 08:00 and again from 16:30', () => {
  const due = bkk('2026-11-24', '17:00');
  assert.deepEqual(dueKinds(due, bkk('2026-11-24', '07:59')), []);
  assert.deepEqual(dueKinds(due, bkk('2026-11-24', '08:00')), ['DUE_TODAY']);
  assert.deepEqual(dueKinds(due, bkk('2026-11-24', '16:29')), ['DUE_TODAY']);
  assert.deepEqual(dueKinds(due, bkk('2026-11-24', '16:30')), ['DUE_TODAY', 'DUE_SOON']);
  assert.deepEqual(dueKinds(due, bkk('2026-11-24', '17:00')), ['DUE_TODAY']);
  assert.deepEqual(dueKinds(due, bkk('2026-11-23', '16:30')), []); // the day before
});

test('[REQ-008][AC-14] the day is the Bangkok day, not the UTC one', () => {
  // 06:00 Bangkok on the 24th is 23:00 UTC on the 23rd
  assert.equal(bangkokDayStart(bkk('2026-11-24', '06:00')).toISOString(), '2026-11-23T17:00:00.000Z');
  const due = bkk('2026-11-25', '00:10'); // just after midnight: due soon from 23:40 the day before
  assert.deepEqual(dueKinds(due, bkk('2026-11-24', '23:45')), ['DUE_SOON']);
  const w = dueWindow(bkk('2026-11-24', '23:45'));
  assert.ok(w.to >= due && w.from <= bkk('2026-11-24', '00:00'));
});
