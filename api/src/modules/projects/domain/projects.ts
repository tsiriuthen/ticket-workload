/**
 * Project rules (REQ-004). Pure functions; the routes load the data and apply them.
 */

export type ProjectStatus = 'IN_DEVELOPMENT' | 'ACTIVE' | 'ON_HOLD' | 'CLOSED';
export type StatusAction = 'PUBLISH' | 'HOLD' | 'CLOSE' | 'REOPEN';

export const MAX_PROJECT_NAME_LENGTH = 200; // design T5 (proposal accepted at G2)
export const MAX_PROJECT_CODE_LENGTH = 30; // design T5
export const MAX_DESCRIPTION_LENGTH = 2000;

export interface Access {
  active: boolean;
  admin: boolean;
  executive: boolean;
}

export interface ProjectRoles {
  createdBy: string;
  ownerUserId: string | null;
  managerIds: string[];
}

export interface Rights {
  editDetails: boolean;
  editPositions: boolean;
  changeStatus: boolean;
  archive: boolean;
}

/** REQ-004 BR-3 rights table: details and positions for creator, owner, admin; status and archive for owner, managers, admin, executive. */
export function projectRights(access: Access, project: ProjectRoles, userId: string): Rights {
  if (!access.active) return { editDetails: false, editPositions: false, changeStatus: false, archive: false };
  const isOwner = project.ownerUserId === userId;
  const isCreator = project.createdBy === userId;
  const isManager = project.managerIds.includes(userId);
  const edit = isCreator || isOwner || access.admin;
  const manage = isOwner || isManager || access.admin || access.executive;
  return { editDetails: edit, editPositions: edit, changeStatus: manage, archive: manage };
}

/** REQ-004 BR-3: executives and admins create projects (R15-Q1). */
export function canCreateProject(access: Access): boolean {
  return access.active && (access.admin || access.executive);
}

/**
 * REQ-004 BR-14b, BR-15, SA S1: Publish, Hold and Close work from every status; Reopen only from closed,
 * and returns the project to in development. Returns null when the action is not allowed.
 */
export function nextStatus(current: ProjectStatus, action: StatusAction): ProjectStatus | null {
  switch (action) {
    case 'PUBLISH':
      return 'ACTIVE';
    case 'HOLD':
      return 'ON_HOLD';
    case 'CLOSE':
      return 'CLOSED';
    case 'REOPEN':
      return current === 'CLOSED' ? 'IN_DEVELOPMENT' : null;
  }
}

/** REQ-004 BR-17: only closed, not yet archived projects can be archived. */
export function canArchive(status: ProjectStatus, archived: boolean): boolean {
  return status === 'CLOSED' && !archived;
}

/** REQ-004 BR-14a: new Tasks may be opened in projects in development or active (used by REQ-005). */
export function opensTasks(status: ProjectStatus): boolean {
  return status === 'IN_DEVELOPMENT' || status === 'ACTIVE';
}

/** REQ-004 BR-7: `<ORG>-<YEAR>-<NNNN>`, the year of the start date. */
export function generatedCode(orgCode: string, year: number, n: number): string {
  return `${orgCode}-${year}-${String(n).padStart(4, '0')}`;
}

/** The calendar year of a start date given as `YYYY-MM-DD` (a date without time, so no time zone applies). */
export function startYear(startDate: string): number {
  return Number(startDate.slice(0, 4));
}

/** REQ-004 BR-5: names are trimmed at both ends and otherwise compared exactly; the same for typed codes (T5). */
export function normaliseText(text: unknown): string {
  return typeof text === 'string' ? text.trim() : '';
}

/** A valid calendar date `YYYY-MM-DD`. */
export function isDate(text: unknown): text is string {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(text + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}
