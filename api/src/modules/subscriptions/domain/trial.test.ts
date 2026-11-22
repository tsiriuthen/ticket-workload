import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canChangePackage, isInTrial, timingFor } from './trial.ts';

const created = new Date('2026-11-23T16:30:00Z'); // 23:30 in Bangkok

test('[REQ-001][AC-12] the first organisation gets a 90-day trial and the package from day 91', () => {
  const t = timingFor(true, created);
  assert.deepEqual(t.trialEndsAt, new Date('2027-02-21T16:30:00Z'));
  assert.deepEqual(t.packageEffectiveAt, t.trialEndsAt);
});

test('[REQ-001][AC-13] an organisation created after the trial is used has no trial and its package starts at once', () => {
  const t = timingFor(false, created);
  assert.equal(t.trialEndsAt, null);
  assert.deepEqual(t.packageEffectiveAt, created);
});

test('[REQ-001][AC-16] an organisation 10 days old is still in its trial', () => {
  const { trialEndsAt } = timingFor(true, created);
  assert.equal(isInTrial(trialEndsAt, new Date('2026-12-03T16:30:00Z')), true);
  assert.equal(isInTrial(trialEndsAt, trialEndsAt!), false);
  assert.equal(isInTrial(null, created), false);
});

test('[REQ-001][AC-17] the package can be changed during the trial but not outside one', () => {
  const { trialEndsAt } = timingFor(true, created);
  assert.equal(canChangePackage(trialEndsAt, new Date('2026-12-03T00:00:00Z')), true);
  assert.equal(canChangePackage(trialEndsAt, new Date('2027-03-01T00:00:00Z')), false);
  assert.equal(canChangePackage(null, created), false);
});
