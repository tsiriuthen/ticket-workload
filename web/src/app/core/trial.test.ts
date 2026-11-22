import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trialDaysLeft } from './trial.ts';

// Created 23:30 on 23 Nov 2026 in Bangkok (16:30 UTC); the trial ends 90 days later.
const created = new Date('2026-11-23T16:30:00Z');
const ends = new Date(created.getTime() + 90 * 86_400_000);

test('[REQ-001][AC-16] 10 days after creation, 80 days are left', () => {
  assert.equal(trialDaysLeft(ends, new Date('2026-12-03T05:00:00Z'), 'Asia/Bangkok'), 80);
});

test('[REQ-001][AC-16] the count follows the display time zone near midnight (S1)', () => {
  // 00:10 on 4 Dec in Bangkok is still 3 Dec in UTC.
  const now = new Date('2026-12-03T17:10:00Z');
  assert.equal(trialDaysLeft(ends, now, 'Asia/Bangkok'), 79);
  assert.equal(trialDaysLeft(ends, now, 'UTC'), 80);
});

test('[REQ-001] on the creation day 90 days are left; after the end none are', () => {
  assert.equal(trialDaysLeft(ends, created, 'Asia/Bangkok'), 90);
  assert.equal(trialDaysLeft(ends, new Date(ends.getTime() + 1000), 'Asia/Bangkok'), 0);
});
