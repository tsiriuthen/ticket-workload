/**
 * OrgChart rules (REQ-003). Pure functions; the routes load the data, hold the per-organisation lock and apply them.
 */

export const DEFAULT_HOURS_PER_DAY = 8; // REQ-003 BR-15
export const MIN_HOURS_PER_DAY = 1;
export const MAX_HOURS_PER_DAY = 24;

export interface TeamNode {
  id: string;
  parentId: string | null;
  headUserId: string;
}

export interface MemberPlacement {
  userId: string;
  teamId: string | null;
  reportsToUserId: string | null;
}

/** Someone's head: one person, or every active executive (BR-7, BR-8, BR-11). */
export type Head = { kind: 'USER'; userId: string } | { kind: 'EXECUTIVES' };

/**
 * Who a member reports to (design, "Who reports to whom"):
 * - a team member reports to the team's head (a head sits in the parent team, so BR-8 follows)
 * - a head without a team (top level) reports to every active executive (BR-7)
 * - anyone else without a team reports to the inviter or reactivator, or to the executives if none is recorded
 */
export function headOf(member: MemberPlacement, teams: TeamNode[]): Head {
  if (member.teamId) {
    const team = teams.find((t) => t.id === member.teamId);
    if (team) return { kind: 'USER', userId: team.headUserId };
  }
  if (teams.some((t) => t.headUserId === member.userId)) return { kind: 'EXECUTIVES' };
  if (member.reportsToUserId) return { kind: 'USER', userId: member.reportsToUserId };
  return { kind: 'EXECUTIVES' };
}

/** A team can be deleted only when it has no members and no sub-teams (BR-4, AC-3). */
export function canDeleteTeam(memberCount: number, childCount: number): boolean {
  return memberCount === 0 && childCount === 0;
}

/** Moving `teamId` under `newParentId` would put it under itself or one of its own sub-teams. */
export function wouldCreateCycle(teamId: string, newParentId: string | null, teams: Pick<TeamNode, 'id' | 'parentId'>[]): boolean {
  const parentOf = new Map(teams.map((t) => [t.id, t.parentId]));
  const seen = new Set<string>();
  let cursor = newParentId;
  while (cursor) {
    if (cursor === teamId) return true;
    if (seen.has(cursor)) return true; // already broken data: refuse rather than loop
    seen.add(cursor);
    cursor = parentOf.get(cursor) ?? null;
  }
  return false;
}

export type PlaceHeadResult = { ok: true; teamId: string | null } | { ok: false; reason: 'ALREADY_HEADS_A_TEAM' };

/**
 * Making `userId` head of `team` (BR-5, BR-6): refused if they already head another team; otherwise their new
 * team is the parent team (null at the top level), wherever they were before.
 */
export function placeHead(userId: string, team: TeamNode, teams: TeamNode[]): PlaceHeadResult {
  if (teams.some((t) => t.id !== team.id && t.headUserId === userId)) return { ok: false, reason: 'ALREADY_HEADS_A_TEAM' };
  return { ok: true, teamId: team.parentId };
}

/** A head cannot be made inactive until replaced (BR-9, AC-8). */
export function canBeInactive(userId: string, teams: TeamNode[]): boolean {
  return !teams.some((t) => t.headUserId === userId);
}

/** A head cannot be moved to any team other than their team's parent until replaced (BR-9, AC-8). */
export function canMoveMember(userId: string, toTeamId: string | null, teams: TeamNode[]): boolean {
  const headed = teams.find((t) => t.headUserId === userId);
  return !headed || headed.parentId === toTeamId;
}

/** Hours per day: an integer from 1 to 24 (BR-15, AC-13). */
export function validHours(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_HOURS_PER_DAY && value <= MAX_HOURS_PER_DAY;
}

/** REQ-007 BR-9: a team and every team under it, at any depth. */
export function teamSubtree(teamId: string, teams: readonly Pick<TeamNode, 'id' | 'parentId'>[]): Set<string> {
  const out = new Set<string>([teamId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const t of teams) {
      if (t.parentId && out.has(t.parentId) && !out.has(t.id)) {
        out.add(t.id);
        grew = true;
      }
    }
  }
  return out;
}
