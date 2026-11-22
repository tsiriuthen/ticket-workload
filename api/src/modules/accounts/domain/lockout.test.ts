import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterFailure, isLocked } from './lockout.ts';

const now = new Date('2026-11-23T10:00:00Z');

test('[REQ-001][AC-8] the fifth wrong password in a row locks the account for 5 minutes', () => {
  for (let n = 1; n <= 4; n++) {
    assert.equal(afterFailure(n, now).lockedUntil, null, `failure ${n} must not lock`);
  }
  const fifth = afterFailure(5, now);
  assert.deepEqual(fifth.lockedUntil, new Date('2026-11-23T10:05:00Z'));
});

test('[REQ-001][AC-8] the account is locked for 5 minutes, then open again', () => {
  const lockedUntil = new Date('2026-11-23T10:05:00Z');
  assert.equal(isLocked(lockedUntil, new Date('2026-11-23T10:04:59Z')), true);
  assert.equal(isLocked(lockedUntil, new Date('2026-11-23T10:05:00Z')), false);
  assert.equal(isLocked(null, now), false);
});

test('[REQ-001][AC-9] the count starts again after the lock is set', () => {
  assert.equal(afterFailure(5, now).failedLoginCount, 0);
});
