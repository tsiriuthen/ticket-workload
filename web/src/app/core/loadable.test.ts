import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LoadRunner, type LoadState } from './load-runner.ts';

function runner() {
  const states: LoadState[] = [];
  const r = new LoadRunner((s) => states.push(s));
  return { r, states };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('[REQ-014][AC-2] a load goes loading, then ready, and applies the data', async () => {
  const { r, states } = runner();
  let applied: string[] = [];
  await r.load(async () => ['ticket'], (v) => (applied = v));
  assert.deepEqual(states, ['loading', 'ready']);
  assert.deepEqual(applied, ['ticket']);
});

test('[REQ-014][AC-7] a failed load goes failed and applies nothing; retry loads again', async () => {
  const { r, states } = runner();
  let calls = 0;
  let applied = 0;
  await r.load(
    async () => {
      calls++;
      if (calls === 1) throw new Error('network');
      return 7;
    },
    (v) => (applied = v),
  );
  assert.deepEqual(states, ['loading', 'failed']);
  assert.equal(applied, 0);
  await r.retry();
  assert.deepEqual(states, ['loading', 'failed', 'loading', 'ready']);
  assert.equal(applied, 7);
});

test('[REQ-014][AC-8] a reload goes back to loading before the new data', async () => {
  const { r, states } = runner();
  await r.load(async () => 1, () => undefined);
  const d = deferred<number>();
  const p = r.load(() => d.promise, () => undefined);
  assert.equal(states.at(-1), 'loading');
  d.resolve(2);
  await p;
  assert.deepEqual(states, ['loading', 'ready', 'loading', 'ready']);
});

test('[REQ-014] a stale answer is dropped when a newer load started', async () => {
  const { r, states } = runner();
  const first = deferred<string>();
  const second = deferred<string>();
  const applied: string[] = [];
  const p1 = r.load(() => first.promise, (v) => applied.push(v));
  const p2 = r.load(() => second.promise, (v) => applied.push(v));
  second.resolve('new');
  await p2;
  first.resolve('old');
  await p1;
  assert.deepEqual(applied, ['new']);
  assert.equal(states.at(-1), 'ready');
});

test('[REQ-014] a stale failure does not replace the newer state', async () => {
  const { r, states } = runner();
  const first = deferred<string>();
  const p1 = r.load(() => first.promise, () => undefined);
  await r.load(async () => 'ok', () => undefined);
  first.reject(new Error('late'));
  await p1;
  assert.equal(states.at(-1), 'ready');
});

test('[REQ-014] an expired session (401) is not shown as a failure', async () => {
  const { r, states } = runner();
  await r.load(async () => {
    throw { status: 401 };
  }, () => undefined);
  assert.deepEqual(states, ['loading']);
});
