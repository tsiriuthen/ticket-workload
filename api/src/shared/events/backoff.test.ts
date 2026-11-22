import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_DELAY_MS, nextAttemptDelayMs } from './backoff.ts';

const noJitter = () => 1;

test('doubles the delay after each failure', () => {
  assert.equal(nextAttemptDelayMs(1, noJitter), 1_000);
  assert.equal(nextAttemptDelayMs(2, noJitter), 2_000);
  assert.equal(nextAttemptDelayMs(5, noJitter), 16_000);
});

test('caps the delay', () => {
  assert.equal(nextAttemptDelayMs(30, noJitter), MAX_DELAY_MS);
});

test('jitter stays between 50% and 100% of the delay', () => {
  assert.equal(nextAttemptDelayMs(3, () => 0), 2_000);
  for (let i = 0; i < 100; i++) {
    const d = nextAttemptDelayMs(3);
    assert.ok(d >= 2_000 && d <= 4_000, `delay ${d} out of range`);
  }
});
