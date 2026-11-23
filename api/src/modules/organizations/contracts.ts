import type { Tx } from '../../shared/db.ts';

/** Events and lookups the organizations module offers other modules. */

export const ORGANIZATION_CREATED = 'organization.created.v1';

export interface OrganizationCreatedV1 {
  organizationId: string;
  createdBy: string;
  createdAt: string; // ISO 8601, UTC
}

/** REQ-004 BR-13: a member was made inactive; projects removes them from every position. */
export const MEMBER_INACTIVATED = 'organization.member-inactivated.v1';

export interface MemberInactivatedV1 {
  organizationId: string;
  userId: string;
  actorUserId: string;
  at: string; // ISO 8601, UTC
}

/*
 * Lookups for the projects module (REQ-004). They take the caller's transaction because Membership and
 * Organization are protected by row-level security: the caller's transaction is already bound to the
 * chosen organisation, so these reads see that organisation only.
 */

/** The organisation's current code, used for generated project codes (REQ-004 BR-7). */
export async function organizationCode(tx: Tx, organizationId: string): Promise<string> {
  const org = await tx.organization.findUnique({ where: { id: organizationId }, select: { code: true } });
  if (!org) throw new Error('organization not found: ' + organizationId);
  return org.code;
}

export interface MemberAccess {
  active: boolean;
  admin: boolean;
  executive: boolean;
}

/** Whether a user is an active member and holds the admin or executive role (REQ-004 BR-3). */
export async function memberAccess(tx: Tx, organizationId: string, userId: string): Promise<MemberAccess> {
  const m = await tx.membership.findUnique({ where: { userId_organizationId: { userId, organizationId } } });
  return { active: m?.status === 'ACTIVE', admin: !!m?.isAdmin, executive: !!m?.isExecutive };
}

/** Which of these users are active members of the organisation (REQ-004 positions). */
export async function activeMemberIds(tx: Tx, organizationId: string, userIds: string[]): Promise<Set<string>> {
  if (userIds.length === 0) return new Set();
  const rows = await tx.membership.findMany({
    where: { organizationId, userId: { in: userIds }, status: 'ACTIVE' },
    select: { userId: true },
  });
  return new Set(rows.map((r) => r.userId));
}
