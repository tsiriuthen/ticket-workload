import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canBeInactive, canDeleteTeam, canMoveMember, headOf, placeHead, teamSubtree, validHours, wouldCreateCycle, type TeamNode } from './org-chart.ts';

// Sales (head Somchai, top level) > Sales North (head Somying), Sales South (head Somsak)
const sales: TeamNode = { id: 'sales', parentId: null, headUserId: 'somchai' };
const north: TeamNode = { id: 'north', parentId: 'sales', headUserId: 'somying' };
const south: TeamNode = { id: 'south', parentId: 'sales', headUserId: 'somsak' };
const teams = [sales, north, south];

test('[REQ-003][AC-3] a team can be deleted only when it has no members and no sub-teams', () => {
  assert.equal(canDeleteTeam(1, 0), false);
  assert.equal(canDeleteTeam(0, 1), false);
  assert.equal(canDeleteTeam(0, 0), true);
});

test('[REQ-003][AC-4] a new head from another team is placed in the parent team', () => {
  const other = [sales, south, { ...north, headUserId: 'nobody' }];
  assert.deepEqual(placeHead('somsri', other[2]!, other), { ok: true, teamId: 'sales' });
  assert.deepEqual(placeHead('somsri', sales, teams), { ok: true, teamId: null }); // top level: no team
});

test('[REQ-003][AC-5] a person who already heads a team cannot head another', () => {
  assert.deepEqual(placeHead('somying', south, teams), { ok: false, reason: 'ALREADY_HEADS_A_TEAM' });
  assert.deepEqual(placeHead('somying', north, teams), { ok: true, teamId: 'sales' }); // same team again is fine
});

test('[REQ-003][AC-7] a top-level head reports to the executives; a sub-team head reports to the parent head', () => {
  assert.deepEqual(headOf({ userId: 'somchai', teamId: null, reportsToUserId: 'admin' }, teams), { kind: 'EXECUTIVES' });
  assert.deepEqual(headOf({ userId: 'somying', teamId: 'sales', reportsToUserId: null }, teams), { kind: 'USER', userId: 'somchai' });
  assert.deepEqual(headOf({ userId: 'staff', teamId: 'north', reportsToUserId: 'admin' }, teams), { kind: 'USER', userId: 'somying' });
});

test('[REQ-003][AC-8] a head cannot be made inactive or moved away from the parent team until replaced', () => {
  assert.equal(canBeInactive('somying', teams), false);
  assert.equal(canMoveMember('somying', 'south', teams), false);
  assert.equal(canMoveMember('somying', null, teams), false);
  assert.equal(canMoveMember('somying', 'sales', teams), true); // the parent team is where a head sits anyway
  assert.equal(canMoveMember('somchai', 'north', teams), false); // top-level head stays without a team
  const replaced = [sales, { ...north, headUserId: 'sompong' }, south];
  assert.equal(canBeInactive('somying', replaced), true);
  assert.equal(canMoveMember('somying', 'south', replaced), true);
});

test('[REQ-003][AC-9] a member without a team reports to the inviter, then to the team head once placed', () => {
  assert.deepEqual(headOf({ userId: 'somsri', teamId: null, reportsToUserId: 'admin' }, teams), { kind: 'USER', userId: 'admin' });
  assert.deepEqual(headOf({ userId: 'somsri', teamId: 'north', reportsToUserId: 'admin' }, teams), { kind: 'USER', userId: 'somying' });
  // REQ-001 creators have no inviter recorded: they report to the executives (design, Data)
  assert.deepEqual(headOf({ userId: 'creator', teamId: null, reportsToUserId: null }, teams), { kind: 'EXECUTIVES' });
});

test('[REQ-003][AC-13] hours per day are integers from 1 to 24', () => {
  for (const ok of [1, 6, 8, 24]) assert.equal(validHours(ok), true, String(ok));
  for (const bad of [0, 25, 7.5, -1, '8', null, Number.NaN]) assert.equal(validHours(bad), false, String(bad));
});

test('[REQ-003] a team cannot be moved under itself or one of its sub-teams', () => {
  assert.equal(wouldCreateCycle('sales', 'sales', teams), true);
  assert.equal(wouldCreateCycle('sales', 'north', teams), true);
  assert.equal(wouldCreateCycle('north', 'south', teams), false);
  assert.equal(wouldCreateCycle('north', null, teams), false);
});

test('[REQ-007][AC-3] a team and every team under it', () => {
  const teams = [
    { id: 'sales', parentId: null },
    { id: 'north', parentId: 'sales' },
    { id: 'north-east', parentId: 'north' },
    { id: 'ops', parentId: null },
  ];
  assert.deepEqual([...teamSubtree('sales', teams)].sort(), ['north', 'north-east', 'sales']);
  assert.deepEqual([...teamSubtree('ops', teams)], ['ops']);
});
