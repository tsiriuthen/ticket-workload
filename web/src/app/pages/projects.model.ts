/** Shapes returned by the projects API (REQ-004). */

export type ProjectStatus = 'IN_DEVELOPMENT' | 'ACTIVE' | 'ON_HOLD' | 'CLOSED';
export type StatusAction = 'PUBLISH' | 'HOLD' | 'CLOSE' | 'REOPEN';

export interface Person {
  userId: string;
  name: string;
}

export interface ProjectRights {
  editDetails: boolean;
  editPositions: boolean;
  changeStatus: boolean;
  archive: boolean;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  description: string | null;
  startDate: string;
  status: ProjectStatus;
  archived: boolean;
  owner: Person | null;
  ownerMissing: boolean;
  managers: Person[];
  seniors: Person[];
  createdBy: Person;
  createdAt: string;
  rights?: ProjectRights;
}

export interface HistoryEntry {
  at: string;
  action: string;
  actor: Person | null;
  details: Record<string, unknown>;
}

/** Status tag colours for PrimeNG p-tag. */
export const STATUS_SEVERITY: Record<ProjectStatus, 'info' | 'success' | 'warn' | 'secondary'> = {
  IN_DEVELOPMENT: 'info',
  ACTIVE: 'success',
  ON_HOLD: 'warn',
  CLOSED: 'secondary',
};

/** Active members for owner and position pickers, from GET /members. */
export interface MemberOption {
  userId: string;
  name: string;
  email: string;
  status: 'ACTIVE' | 'INACTIVE';
}
