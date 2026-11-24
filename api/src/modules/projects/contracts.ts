import type { Tx } from '../../shared/db.ts';
import { opensTasks, type ProjectStatus } from './domain/projects.ts';

/** Events and lookups the projects module offers other modules (REQ-005). */

/** Every status change of a project; tasks cancels open Tickets when `to` is CLOSED (REQ-005 BR-27, design T2). */
export const PROJECT_STATUS_CHANGED = 'project.status-changed.v1';

export interface ProjectStatusChangedV1 {
  organizationId: string;
  projectId: string;
  from: ProjectStatus;
  to: ProjectStatus;
  actorUserId: string;
  at: string; // ISO 8601, UTC
}

/** REQ-008 BR-6: people were set as or removed from a project position. */
export const PROJECT_POSITIONS_CHANGED = 'project.positions-changed.v1';

export interface PositionChange {
  userId: string;
  position: 'OWNER' | 'MANAGER' | 'SENIOR';
  change: 'ADDED' | 'REMOVED';
}

export interface ProjectPositionsChangedV1 {
  organizationId: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  changes: PositionChange[];
  actorUserId: string;
  at: string;
}

export interface ProjectForTasks {
  exists: boolean;
  name: string;
  code: string;
  /** new Tasks may be opened (REQ-004 BR-14a) */
  opensTasks: boolean;
  closed: boolean;
}

/**
 * What tasks needs to know about a project, read in the caller's transaction (bound to the organisation by RLS),
 * so the check and the write that depends on it see the same state.
 */
export async function projectForTasks(tx: Tx, organizationId: string, projectId: string): Promise<ProjectForTasks> {
  const p = await tx.project.findFirst({ where: { id: projectId, organizationId }, select: { name: true, code: true, status: true, archivedAt: true } });
  if (!p) return { exists: false, name: '', code: '', opensTasks: false, closed: false };
  return { exists: true, name: p.name, code: p.code, opensTasks: !p.archivedAt && opensTasks(p.status), closed: p.status === 'CLOSED' };
}

/** Names and codes of several projects, for Todo and Follow up lists. */
export async function projectLabels(tx: Tx, organizationId: string, projectIds: string[]): Promise<Map<string, { name: string; code: string }>> {
  if (projectIds.length === 0) return new Map();
  const rows = await tx.project.findMany({ where: { organizationId, id: { in: projectIds } }, select: { id: true, name: true, code: true } });
  return new Map(rows.map((r) => [r.id, { name: r.name, code: r.code }]));
}
