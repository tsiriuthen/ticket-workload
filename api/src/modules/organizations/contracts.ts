import type { Tx } from '../../shared/db.ts';
import { headOf, teamSubtree, type Head } from './domain/org-chart.ts';
import { teamNodes } from './org-tree.ts';

export type { Head } from './domain/org-chart.ts';

/** Events and lookups the organizations module offers other modules. */

export const ORGANIZATION_CREATED = 'organization.created.v1';

export interface OrganizationCreatedV1 {
  organizationId: string;
  createdBy: string;
  createdAt: string; // ISO 8601, UTC
}

/** REQ-004 BR-13: a member was made inactive; projects removes them from every position. */
export const MEMBER_INACTIVATED = 'organization.member-inactivated.v1';

/** REQ-008 BR-6: a member's roles changed. */
export const MEMBER_ROLES_CHANGED = 'organization.member-roles-changed.v1';

export interface MemberRolesChangedV1 {
  organizationId: string;
  userId: string;
  roles: { admin: boolean; executive: boolean };
  actorUserId: string;
  at: string;
}

/** REQ-008 BR-6: an organisation invited an email; `invitedUserId` is set when that email has an account. */
export const INVITATION_CREATED = 'organization.invitation-created.v1';

export interface InvitationCreatedV1 {
  organizationId: string;
  organizationName: string;
  invitationId: string;
  invitedUserId: string | null;
  actorUserId: string;
  at: string;
}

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

/*
 * Lookups for the tasks module (REQ-005 head approval). They read the chart as it is inside the caller's
 * transaction, so a member moved to another team is approved by the new head (REQ-005 BR-15).
 */

/** Who heads a member now (REQ-003): one person, or every active executive. */
export async function headOfMember(tx: Tx, organizationId: string, userId: string): Promise<Head> {
  const heads = await headsOf(tx, organizationId, [userId]);
  return heads.get(userId) ?? { kind: 'EXECUTIVES' };
}

/** The head of each of these members, read in one go (for Todo lists). */
export async function headsOf(tx: Tx, organizationId: string, userIds: string[]): Promise<Map<string, Head>> {
  if (userIds.length === 0) return new Map();
  const [teams, members] = await Promise.all([
    teamNodes(tx, organizationId),
    tx.membership.findMany({ where: { organizationId, userId: { in: userIds } }, select: { userId: true, teamId: true, reportsToUserId: true } }),
  ]);
  return new Map(members.map((m) => [m.userId, headOf(m, teams)]));
}

/**
 * Whether `approverId` decides for `memberId` now: the member's head, or an active executive when the head is
 * the executives (REQ-005 BR-12, BR-14). A member never decides for themself (REQ-005 design S2). The same check
 * tells whether a Requester is the member's direct head (BR-13, design S1).
 */
export async function canApproveFor(tx: Tx, organizationId: string, approverId: string, memberId: string): Promise<boolean> {
  if (approverId === memberId) return false;
  const approver = await memberAccess(tx, organizationId, approverId);
  if (!approver.active) return false;
  const head = await headOfMember(tx, organizationId, memberId);
  return head.kind === 'USER' ? head.userId === approverId : approver.executive;
}

/** Of these members, the ones `approverId` decides for now (one read for a whole Todo list). */
export async function approvableMembers(tx: Tx, organizationId: string, approverId: string, memberIds: string[]): Promise<Set<string>> {
  const approver = await memberAccess(tx, organizationId, approverId);
  if (!approver.active) return new Set();
  const heads = await headsOf(tx, organizationId, memberIds);
  const out = new Set<string>();
  for (const [memberId, head] of heads) {
    if (memberId === approverId) continue;
    if (head.kind === 'USER' ? head.userId === approverId : approver.executive) out.add(memberId);
  }
  return out;
}

/**
 * REQ-006 BR-10: a Ticket is transferred only between active members of the same team. A team head sits in the
 * parent team (REQ-003), so a head and their own members are not the same team; a member without a team has none.
 */
export async function sameTeam(tx: Tx, organizationId: string, a: string, b: string): Promise<'SAME' | 'NO_TEAM' | 'OTHER'> {
  const rows = await tx.membership.findMany({ where: { organizationId, userId: { in: [a, b] }, status: 'ACTIVE' }, select: { userId: true, teamId: true } });
  const from = rows.find((r) => r.userId === a);
  const to = rows.find((r) => r.userId === b);
  if (!from?.teamId) return 'NO_TEAM';
  return to?.teamId === from.teamId ? 'SAME' : 'OTHER';
}

/*
 * Lookups for workload (REQ-007), read in the caller's transaction so RLS keeps them to the chosen organisation.
 */

export interface WorkloadPerson {
  userId: string;
  teamId: string | null;
  teamName: string | null;
  hoursPerDay: number;
}

/** Active members with their team and working hours per day (REQ-003 BR-15); all active members when no ids are given. */
export async function workloadPeople(tx: Tx, organizationId: string, userIds?: string[]): Promise<WorkloadPerson[]> {
  const [teams, members] = await Promise.all([
    teamNodes(tx, organizationId),
    tx.membership.findMany({
      where: { organizationId, status: 'ACTIVE', ...(userIds ? { userId: { in: userIds } } : {}) },
      select: { userId: true, teamId: true, hoursPerDay: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);
  const name = new Map(teams.map((t) => [t.id, t.name]));
  return members.map((m) => ({ userId: m.userId, teamId: m.teamId, teamName: m.teamId ? (name.get(m.teamId) ?? null) : null, hoursPerDay: m.hoursPerDay }));
}

/**
 * Who `viewerId` sees on the team dashboard (REQ-007 BR-9, design S2): every active member for executives and admins;
 * for a team head, the members of that team and of every team under it, plus themself; otherwise only themself.
 */
export async function visibleMembers(tx: Tx, organizationId: string, viewerId: string): Promise<Set<string>> {
  const viewer = await memberAccess(tx, organizationId, viewerId);
  if (!viewer.active) return new Set();
  const members = await tx.membership.findMany({ where: { organizationId, status: 'ACTIVE' }, select: { userId: true, teamId: true } });
  if (viewer.admin || viewer.executive) return new Set(members.map((m) => m.userId));
  const teams = await teamNodes(tx, organizationId);
  const headed = teams.find((t) => t.headUserId === viewerId);
  if (!headed) return new Set([viewerId]);
  const subtree = teamSubtree(headed.id, teams);
  return new Set([viewerId, ...members.filter((m) => m.teamId && subtree.has(m.teamId)).map((m) => m.userId)]);
}

/** Active executives, who decide for heads of top-level teams (REQ-005 BR-12), for REQ-008 notifications. */
export async function activeExecutives(tx: Tx, organizationId: string): Promise<string[]> {
  const rows = await tx.membership.findMany({ where: { organizationId, status: 'ACTIVE', isExecutive: true }, select: { userId: true } });
  return rows.map((r) => r.userId);
}
