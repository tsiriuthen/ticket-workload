/** Shapes returned by the tasks API (REQ-005). */
import type { Person } from './projects.model';

export type TicketStatus = 'WAITING_ESTIMATE' | 'REJECTED' | 'WAITING_REQUESTER' | 'HOLD' | 'WAITING_HEAD' | 'SENT_BACK' | 'IN_PROGRESS' | 'CANCELLED';
export type TaskStatus = 'CANCELLED' | 'DONE' | 'IN_PROGRESS' | 'WAITING_APPROVAL' | 'PENDING';
export type Priority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type TicketAction = 'ESTIMATE' | 'REJECT' | 'APPROVE_TIME' | 'DECLINE_TIME' | 'HEAD_APPROVE' | 'HEAD_DECLINE' | 'RESEND' | 'REASSIGN' | 'CANCEL';

export const PRIORITIES: Priority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

/** A row of Todo or Follow up (GET /me/todo, /me/follow-up). */
export interface ListItem {
  ticketId: string;
  taskId: string;
  title: string;
  priority: Priority;
  dueAt: string | null;
  project: { id: string; code: string; name: string };
  status: TicketStatus;
  taskStatus: TaskStatus;
  requester: Person;
  assignee: Person;
  updatedAt: string;
}

export interface TaskDetail {
  id: string;
  project: { id: string; code: string; name: string; closed: boolean };
  requester: Person;
  revision: number;
  title: string;
  details: string;
  priority: Priority;
  dueAt: string | null;
  status: TaskStatus;
  createdAt: string;
  canEdit: boolean;
}

export interface TicketDetail {
  id: string;
  assignee: Person;
  status: TicketStatus;
  estimateMinutes: number | null;
  estimatedRevision: number | null;
  newerRevision: boolean;
  reason: string | null;
  actions: TicketAction[];
}

export interface TaskHistoryEntry {
  at: string;
  action: string;
  ticketId: string | null;
  actor: Person | null;
  details: Record<string, unknown>;
}

export interface Revision {
  revision: number;
  title: string;
  details: string;
  priority: Priority;
  dueAt: string | null;
  createdAt: string;
}

export const TICKET_SEVERITY: Record<TicketStatus, 'info' | 'success' | 'warn' | 'danger' | 'secondary' | 'contrast'> = {
  WAITING_ESTIMATE: 'info',
  REJECTED: 'danger',
  WAITING_REQUESTER: 'warn',
  HOLD: 'warn',
  WAITING_HEAD: 'warn',
  SENT_BACK: 'danger',
  IN_PROGRESS: 'success',
  CANCELLED: 'secondary',
};

export const TASK_SEVERITY: Record<TaskStatus, 'info' | 'success' | 'warn' | 'secondary' | 'contrast'> = {
  PENDING: 'info',
  WAITING_APPROVAL: 'warn',
  IN_PROGRESS: 'success',
  DONE: 'contrast',
  CANCELLED: 'secondary',
};

export const PRIORITY_SEVERITY: Record<Priority, 'secondary' | 'info' | 'warn' | 'danger'> = {
  LOW: 'secondary',
  NORMAL: 'info',
  HIGH: 'warn',
  URGENT: 'danger',
};

/** A `datetime-local` value (local time, no zone) to an ISO string in UTC, or null when empty. */
export function localToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toISOString();
}

/** An ISO string to a `datetime-local` value in the user's time zone. */
export function isoToLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
