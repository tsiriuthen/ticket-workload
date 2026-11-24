import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actualMinutes, counts, overEstimate, workloadOf } from './workload.ts';

const h = (hours: number) => hours * 60;

test('[REQ-007][AC-1] in progress and Recheck count; waiting to start does not', () => {
  const tickets = [
    { status: 'IN_PROGRESS' as const, m: h(16) },
    { status: 'RECHECK' as const, m: h(8) },
    { status: 'WAITING_START' as const, m: h(4) },
  ];
  const w = workloadOf(tickets.filter((t) => counts(t.status)).map((t) => t.m), 8);
  assert.deepEqual(w, { minutes: h(24), days: 3, level: 'OVER' });
});

test('[REQ-007][AC-2] submitted counts; done does not; days with one decimal', () => {
  assert.equal(counts('SUBMITTED'), true);
  assert.equal(counts('DONE'), false);
  assert.equal(workloadOf([h(6)], 4).days, 1.5);
});

test('[REQ-007][AC-8] room, nearly overloaded and overloaded against one working day', () => {
  assert.equal(workloadOf([h(6)], 8).level, 'OK');
  assert.equal(workloadOf([h(7)], 8).level, 'NEAR');
  assert.equal(workloadOf([h(9)], 8).level, 'OVER');
  // design S3: strictly more
  assert.equal(workloadOf([h(6.4)], 8).level, 'OK'); // exactly 80%
  assert.equal(workloadOf([h(8)], 8).level, 'NEAR'); // exactly one day
});

test('[REQ-007][AC-12] a Ticket is over its estimate by clock time since its latest start', () => {
  const now = new Date('2026-11-24T12:00:00Z');
  const started = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3_600_000);
  assert.equal(overEstimate({ status: 'IN_PROGRESS', estimateMinutes: h(2), startedAt: started(3), doneAt: null }, now), true);
  assert.equal(overEstimate({ status: 'IN_PROGRESS', estimateMinutes: h(4), startedAt: started(1), doneAt: null }, now), false);
  assert.equal(overEstimate({ status: 'WAITING_START', estimateMinutes: h(1), startedAt: null, doneAt: null }, now), false);
});

test('[REQ-007][AC-13] a done Ticket compares its actual time with its estimate', () => {
  const startedAt = new Date('2026-11-24T08:00:00Z');
  const doneAt = new Date('2026-11-24T14:00:00Z');
  const t = { status: 'DONE' as const, estimateMinutes: h(4), startedAt, doneAt };
  assert.equal(actualMinutes(t), h(6));
  assert.equal(overEstimate(t, new Date()), true);
});
