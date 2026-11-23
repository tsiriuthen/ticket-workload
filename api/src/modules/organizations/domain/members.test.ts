import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canManageMembers,
  decideInvite,
  invitationExpiry,
  isExpired,
  leavesNoActiveAdmin,
  legacyRole,
  removesEmployee,
} from './members.ts';

const created = new Date('2026-11-23T10:00:00Z');

test('[REQ-002][AC-5] an invitation can be accepted at 71 hours and is expired at 72 hours', () => {
  const expiresAt = invitationExpiry(created);
  assert.deepEqual(expiresAt, new Date('2026-11-26T10:00:00Z'));
  assert.equal(isExpired(expiresAt, new Date('2026-11-26T09:00:00Z')), false); // 71 h
  assert.equal(isExpired(expiresAt, new Date('2026-11-26T10:00:00Z')), true); // 72 h
});

test('[REQ-002][AC-7] active admins and executives may manage members; employees and inactive members may not', () => {
  assert.equal(canManageMembers({ isAdmin: true, isExecutive: false, status: 'ACTIVE' }), true);
  assert.equal(canManageMembers({ isAdmin: false, isExecutive: true, status: 'ACTIVE' }), true);
  assert.equal(canManageMembers({ isAdmin: false, isExecutive: false, status: 'ACTIVE' }), false);
  assert.equal(canManageMembers({ isAdmin: true, isExecutive: true, status: 'INACTIVE' }), false);
});

test('[REQ-002][AC-8] inviting an active member is refused', () => {
  assert.equal(decideInvite({ member: { isAdmin: false, isExecutive: false, status: 'ACTIVE' }, hasPendingInvitation: false }), 'REFUSE_MEMBER');
});

test('[REQ-002][AC-9] inviting an inactive member is refused with a hint to reactivate', () => {
  assert.equal(decideInvite({ member: { isAdmin: false, isExecutive: false, status: 'INACTIVE' }, hasPendingInvitation: false }), 'REFUSE_INACTIVE');
});

test('[REQ-002][AC-10] inviting an email with a pending invitation replaces it; otherwise a new one is created', () => {
  assert.equal(decideInvite({ member: null, hasPendingInvitation: true }), 'REPLACE_PENDING');
  assert.equal(decideInvite({ member: null, hasPendingInvitation: false }), 'CREATE');
});

test('[REQ-002][AC-13] the last active admin cannot lose the role or be made inactive; inactive admins do not count', () => {
  const admins = [
    { userId: 'a', status: 'ACTIVE' as const },
    { userId: 'b', status: 'INACTIVE' as const },
  ];
  assert.equal(leavesNoActiveAdmin(admins, 'a', { isAdmin: false, isExecutive: false, status: 'ACTIVE' }), true);
  assert.equal(leavesNoActiveAdmin(admins, 'a', { isAdmin: true, isExecutive: false, status: 'INACTIVE' }), true);
});

test('[REQ-002][AC-14] one of two active admins can lose the role', () => {
  const admins = [
    { userId: 'a', status: 'ACTIVE' as const },
    { userId: 'b', status: 'ACTIVE' as const },
  ];
  assert.equal(leavesNoActiveAdmin(admins, 'a', { isAdmin: false, isExecutive: false, status: 'ACTIVE' }), false);
});

test('[REQ-002] promoting someone or touching a non-admin never trips the last-admin rule', () => {
  const admins = [{ userId: 'a', status: 'ACTIVE' as const }];
  assert.equal(leavesNoActiveAdmin(admins, 'c', { isAdmin: false, isExecutive: true, status: 'INACTIVE' }), false);
  assert.equal(leavesNoActiveAdmin(admins, 'a', { isAdmin: true, isExecutive: true, status: 'ACTIVE' }), false);
});

test('[REQ-002][AC-15] removing the employee role is detected', () => {
  assert.equal(removesEmployee({ employee: false }), true);
  assert.equal(removesEmployee({ admin: true }), false);
});

test('[REQ-002] the deprecated role column follows the admin flag', () => {
  assert.equal(legacyRole(true), 'ORG_ADMIN');
  assert.equal(legacyRole(false), 'MEMBER');
});
