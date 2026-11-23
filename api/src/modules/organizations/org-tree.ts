import type { Tx } from '../../shared/db.ts';
import type { TeamNode } from './domain/org-chart.ts';

/**
 * Serialise every change to an organisation's tree (teams, heads, who sits in which team) for the rest of the
 * transaction (REQ-003 design, Concurrency). Two moves cannot build a cycle and two "make X head" requests
 * cannot both pass the one-team-per-head check.
 */
export async function lockOrgTree(tx: Tx, organizationId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${organizationId}))`;
}

/** The organisation's teams as tree nodes (RLS limits them to the chosen organisation). */
export async function teamNodes(tx: Tx, organizationId: string): Promise<(TeamNode & { name: string })[]> {
  return tx.team.findMany({ where: { organizationId }, select: { id: true, name: true, parentId: true, headUserId: true }, orderBy: { createdAt: 'asc' } });
}
