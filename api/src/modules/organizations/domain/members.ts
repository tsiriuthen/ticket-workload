/**
 * Members, roles and invitations (REQ-002). Pure rules; the routes load the data and apply them.
 */

export const INVITATION_HOURS = 72; // REQ-002 BR-10, R9-Q9, R10-Q8

export interface MemberState {
  isAdmin: boolean;
  isExecutive: boolean;
  status: 'ACTIVE' | 'INACTIVE';
}

/** Expiry 72 hours after creation (BR-10). */
export function invitationExpiry(createdAt: Date): Date {
  return new Date(createdAt.getTime() + INVITATION_HOURS * 60 * 60 * 1000);
}

/** Expired from exactly 72 hours on: 71 h can still be accepted, 72 h cannot (AC-5). */
export function isExpired(expiresAt: Date, now: Date): boolean {
  return now.getTime() >= expiresAt.getTime();
}

/** Invite, cancel, change roles, inactivate, reactivate: an active admin or executive (BR-6, BR-8, BR-11, BR-16, BR-18). */
export function canManageMembers(member: MemberState): boolean {
  return member.status === 'ACTIVE' && (member.isAdmin || member.isExecutive);
}

export type InviteDecision = 'REFUSE_MEMBER' | 'REFUSE_INACTIVE' | 'REPLACE_PENDING' | 'CREATE';

/**
 * What to do when an email is invited (BR-12 to BR-14):
 * an active member is refused, an inactive one is refused with a hint to reactivate, and an existing pending
 * invitation (expired or not) is replaced by the new one.
 */
export function decideInvite(existing: { member: MemberState | null; hasPendingInvitation: boolean }): InviteDecision {
  if (existing.member?.status === 'ACTIVE') return 'REFUSE_MEMBER';
  if (existing.member?.status === 'INACTIVE') return 'REFUSE_INACTIVE';
  if (existing.hasPendingInvitation) return 'REPLACE_PENDING';
  return 'CREATE';
}

export interface RoleChange {
  employee?: boolean;
  admin?: boolean;
  executive?: boolean;
}

/** The employee role cannot be removed (BR-1, AC-15). */
export function removesEmployee(change: RoleChange): boolean {
  return change.employee === false;
}

/**
 * At least one active admin must remain (BR-5, R10-Q7). `admins` are the organisation's current admin
 * memberships (locked by the caller); `after` is the target member's state once the change is applied.
 */
export function leavesNoActiveAdmin(admins: { userId: string; status: 'ACTIVE' | 'INACTIVE' }[], targetUserId: string, after: MemberState): boolean {
  const othersActive = admins.filter((a) => a.userId !== targetUserId && a.status === 'ACTIVE').length;
  const targetActiveAdmin = after.isAdmin && after.status === 'ACTIVE';
  return othersActive === 0 && !targetActiveAdmin;
}

/** Deprecated Membership.role kept in step during the expand step (design, Data). */
export function legacyRole(isAdmin: boolean): 'ORG_ADMIN' | 'MEMBER' {
  return isAdmin ? 'ORG_ADMIN' : 'MEMBER';
}
