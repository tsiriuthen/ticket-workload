import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeNewest } from './notifications-merge.ts';

const n = (id: string, readAt: string | null = null) => ({ id, readAt });

test('[REQ-014][AC-11] a live notification is added on top and the items shown stay', () => {
  const shown = [n('b'), n('a')];
  const merged = mergeNewest(shown, [n('c'), n('b'), n('a')]);
  assert.deepEqual(merged.map((x) => x.id), ['c', 'b', 'a']);
});

test('[REQ-014][AC-11] older items loaded with Show more are kept after a live update', () => {
  const shown = [n('d'), n('c'), n('b'), n('a')]; // a and b came from "Show more"
  const merged = mergeNewest(shown, [n('e'), n('d'), n('c')]);
  assert.deepEqual(merged.map((x) => x.id), ['e', 'd', 'c', 'b', 'a']);
});

test('[REQ-014] the newest page wins for items in both lists (read state is fresh)', () => {
  const merged = mergeNewest([n('a', null)], [n('a', '2026-12-01T00:00:00Z')]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0]!.readAt, '2026-12-01T00:00:00Z');
});
