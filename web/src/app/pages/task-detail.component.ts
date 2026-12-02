import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { apiError } from '../core/http';
import { I18nService } from '../core/i18n.service';
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { SkeletonComponent } from './skeleton.component';
import { OverloadWarningComponent } from './overload-warning.component';
import type { MemberOption } from './projects.model';
import {
  isoToLocal,
  localToIso,
  PRIORITIES,
  PRIORITY_SEVERITY,
  TASK_SEVERITY,
  TICKET_SEVERITY,
  type Revision,
  type TaskDetail,
  type TaskHistoryEntry,
  type TicketAction,
  type TicketDetail,
} from './tasks.model';

/** Actions that open a dialog for input; the others are sent at once. */
const WITH_DIALOG: TicketAction[] = ['ESTIMATE', 'REJECT', 'HEAD_DECLINE', 'RESEND', 'REASSIGN', 'CANCEL', 'SUBMIT', 'RETURN', 'REQUEST_TRANSFER'];
const PATH: Record<TicketAction, string> = {
  ESTIMATE: 'estimate',
  REJECT: 'reject',
  APPROVE_TIME: 'approve-time',
  DECLINE_TIME: 'decline-time',
  HEAD_APPROVE: 'head-approve',
  HEAD_DECLINE: 'head-decline',
  RESEND: 'resend',
  REASSIGN: 'reassign',
  CANCEL: 'cancel',
  START: 'start',
  SUBMIT: 'submit',
  ACCEPT: 'accept',
  RETURN: 'return',
  RESTART: 'restart',
  REQUEST_TRANSFER: 'transfer',
  ACCEPT_TRANSFER: 'transfer/accept',
  DECLINE_TRANSFER: 'transfer/decline',
  CANCEL_TRANSFER: 'transfer/cancel',
};

/** A member from GET /org-chart, for transfer targets in the same team (REQ-006 BR-10). */
interface ChartMember {
  userId: string;
  name: string;
  email: string;
  teamId: string | null;
}

/**
 * Task details (REQ-005): fields and revision, the single Task status, each Ticket with the buttons the caller may
 * press (from the API), history and old revisions. Only the people involved can open it (BR-25). REQ-006 adds the work
 * steps, transfers, start and finish times, Add assignees and Mark as Done.
 */
@Component({
  selector: 'app-task-detail',
  imports: [DatePipe, FormsModule, RouterLink, ButtonModule, DialogModule, InputTextModule, MultiSelectModule, SelectModule, TagModule, OverloadWarningComponent, SkeletonComponent, LoadFailedComponent],
  templateUrl: './task-detail.component.html',
})
export class TaskDetailComponent {
  /** Route parameter (withComponentInputBinding). */
  readonly id = input.required<string>();
  /** Query param `from`: the list the Task was opened from, so the back link returns there. */
  readonly from = input<string>();
  protected readonly i18n = inject(I18nService);
  private readonly http = inject(HttpClient);

  protected readonly task = signal<TaskDetail | null>(null);
  protected readonly tickets = signal<TicketDetail[]>([]);
  protected readonly history = signal<TaskHistoryEntry[]>([]);
  private readonly people = signal<Record<string, string>>({});
  protected readonly notFound = signal(false);
  private readonly errorCode = signal<string | null>(null);
  private readonly fieldCodes = signal<Record<string, string>>({});
  protected readonly error = computed(() => (this.errorCode() ? this.i18n.code('error', this.errorCode()!) : ''));
  protected readonly saved = signal(false);
  protected readonly priorities = computed(() => PRIORITIES.map((p) => ({ label: this.i18n.t(`priority.${p}`), value: p })));
  private readonly members = signal<MemberOption[]>([]);
  /** Names for the overload warning (REQ-007 BR-8): members and teammates. */
  protected readonly names = computed(() => ({
    ...Object.fromEntries(this.members().map((m) => [m.userId, m.name])),
    ...Object.fromEntries(this.teammates().map((t) => [t.value, t.label.replace(/ \(.*\)$/, '')])),
  }));
  protected readonly memberOptions = computed(() =>
    this.members()
      .filter((m) => m.status === 'ACTIVE')
      .map((m) => ({ label: `${m.name} (${m.email})`, value: m.userId })),
  );

  // dialogs
  protected readonly dialog = signal<{ action: TicketAction; ticket: TicketDetail } | null>(null);
  protected readonly editing = signal(false);
  protected readonly revision = signal<Revision | null>(null);
  /** The revision number asked for; its dialog opens at once and shows the skeleton while it loads (REQ-014 S3). */
  protected readonly revisionAsked = signal<number | null>(null);

  /** The Task, its Tickets and history load as one part; reloads after an action show the skeleton (REQ-014 BR-2, BR-12). */
  protected readonly view = loadable();
  /** People lists in the step dialog (transfer, reassign) and the add-assignees dialog, and an old revision (REQ-014 S3). */
  protected readonly transferView = loadable();
  protected readonly reassignView = loadable();
  protected readonly addView = loadable();
  protected readonly revisionView = loadable();
  protected stepDraft = { hours: 0, minutes: 0, reason: '', userId: null as string | null, solution: '', note: '' };
  /** Same-team members for a transfer (REQ-006 BR-10); filled when the Transfer dialog opens. */
  protected readonly teammates = signal<{ label: string; value: string }[]>([]);
  protected readonly adding = signal(false);
  protected readonly markingDone = signal(false);
  protected addDraft: string[] = [];
  /** Active members who may get a new Ticket: not the Requester, no live Ticket in this Task (REQ-006 BR-17). */
  protected readonly addOptions = computed(() => {
    const t = this.task();
    const busy = new Set(this.tickets().filter((k) => k.status !== 'DONE' && k.status !== 'CANCELLED').map((k) => k.assignee.userId));
    return this.memberOptions().filter((m) => m.value !== t?.requester.userId && !busy.has(m.value));
  });
  protected taskDraft = { title: '', details: '', priority: 'NORMAL', dueAt: '' };

  protected ticketSeverity(s: string) {
    return TICKET_SEVERITY[s as keyof typeof TICKET_SEVERITY];
  }
  protected taskSeverity(s: string) {
    return TASK_SEVERITY[s as keyof typeof TASK_SEVERITY];
  }
  protected prioritySeverity(s: string) {
    return PRIORITY_SEVERITY[s as keyof typeof PRIORITY_SEVERITY];
  }

  constructor() {
    // REQ-008: a notification can open another Task while this page is shown; the router keeps the component
    effect(() => {
      this.id();
      untracked(() => {
        this.notFound.set(false);
        void this.reload();
      });
    });
  }

  private reload(): Promise<void> {
    return this.view.load(
      async () => {
        try {
          return await firstValueFrom(
            this.http.get<{ task: TaskDetail; tickets: TicketDetail[]; history: TaskHistoryEntry[]; people: Record<string, string> }>(`/api/tasks/${this.id()}`),
          );
        } catch (err) {
          if (apiError(err).code === 'TASK_NOT_FOUND') return null;
          throw err;
        }
      },
      (r) => {
        if (!r) {
          this.task.set(null);
          this.notFound.set(true);
          return;
        }
        this.task.set(r.task);
        this.tickets.set(r.tickets);
        this.history.set(r.history);
        this.people.set(r.people);
      },
    );
  }

  protected duration(minutes: number | null): string {
    if (minutes === null) return '—';
    return this.i18n
      .t('tasks.duration')
      .replace('{h}', String(Math.floor(minutes / 60)))
      .replace('{m}', String(minutes % 60));
  }

  protected fieldError(field: string): string {
    const code = this.fieldCodes()[field];
    return code ? this.i18n.code('field', code) : '';
  }

  private async act(request: () => Promise<unknown>, after?: () => void): Promise<void> {
    this.errorCode.set(null);
    this.fieldCodes.set({});
    this.saved.set(false);
    try {
      await request();
      after?.();
      this.saved.set(true);
    } catch (err) {
      const e = apiError(err);
      this.fieldCodes.set(e.details?.fields ?? {});
      this.errorCode.set(e.code === 'VALIDATION_FAILED' ? null : e.code);
    }
    await this.reload();
  }

  /** REQ-008 BR-7, BR-8: remind the assignee or the head; the button turns off for 24 hours. */
  protected async remind(ticket: TicketDetail): Promise<void> {
    await this.act(() => firstValueFrom(this.http.post(`/api/tickets/${ticket.id}/remind`, {})));
  }

  protected async press(action: TicketAction, ticket: TicketDetail): Promise<void> {
    if (!WITH_DIALOG.includes(action)) {
      await this.act(() => firstValueFrom(this.http.post(`/api/tickets/${ticket.id}/${PATH[action]}`, {})));
      return;
    }
    const t = this.task()!;
    this.stepDraft = {
      hours: ticket.estimateMinutes ? Math.floor(ticket.estimateMinutes / 60) : 0,
      minutes: ticket.estimateMinutes ? ticket.estimateMinutes % 60 : 0,
      reason: '',
      userId: null,
      solution: '',
      note: '',
    };
    this.taskDraft = { title: t.title, details: t.details, priority: t.priority, dueAt: isoToLocal(t.dueAt) };
    this.errorCode.set(null);
    this.fieldCodes.set({});
    this.dialog.set({ action, ticket });
    if (action === 'REQUEST_TRANSFER') await this.loadTeammates(ticket.assignee.userId);
    // each list keeps its own state, so a list loaded once is not loaded again (REQ-014 S3)
    if (action === 'REASSIGN' && !this.reassignView.ready()) {
      await this.reassignView.load(
        () => firstValueFrom(this.http.get<{ members: MemberOption[] }>('/api/members')),
        (r) => this.members.set(r.members),
      );
    }
  }

  /** The body sent for a dialog action; a resend sends only the fields that changed, so no edit means no revision. */
  private stepBody(action: TicketAction): object {
    switch (action) {
      case 'ESTIMATE':
        return { hours: Number(this.stepDraft.hours), minutes: Number(this.stepDraft.minutes) };
      case 'REJECT':
      case 'HEAD_DECLINE':
        return { reason: this.stepDraft.reason };
      case 'REASSIGN':
      case 'REQUEST_TRANSFER':
        return { userId: this.stepDraft.userId };
      case 'SUBMIT':
        return { solution: this.stepDraft.solution };
      case 'RETURN':
        return { note: this.stepDraft.note };
      case 'RESEND':
        return this.changedFields();
      default:
        return {};
    }
  }

  private changedFields(): Record<string, unknown> {
    const t = this.task()!;
    const out: Record<string, unknown> = {};
    if (this.taskDraft.title !== t.title) out['title'] = this.taskDraft.title;
    if (this.taskDraft.details !== t.details) out['details'] = this.taskDraft.details;
    if (this.taskDraft.priority !== t.priority) out['priority'] = this.taskDraft.priority;
    if (this.taskDraft.dueAt !== isoToLocal(t.dueAt)) out['dueAt'] = localToIso(this.taskDraft.dueAt);
    return out;
  }

  protected confirmStep(): Promise<void> {
    const d = this.dialog()!;
    return this.act(
      () => firstValueFrom(this.http.post(`/api/tickets/${d.ticket.id}/${PATH[d.action]}`, this.stepBody(d.action))),
      () => this.dialog.set(null),
    );
  }

  private loadTeammates(assigneeId: string): Promise<void> {
    return this.transferView.load(
      () => firstValueFrom(this.http.get<{ members: ChartMember[] }>('/api/org-chart')),
      (chart) => {
        const mine = chart.members.find((m) => m.userId === assigneeId)?.teamId ?? null;
        const requester = this.task()?.requester.userId;
        this.teammates.set(
          mine === null
            ? []
            : chart.members.filter((m) => m.teamId === mine && m.userId !== assigneeId && m.userId !== requester).map((m) => ({ label: `${m.name} (${m.email})`, value: m.userId })),
        );
      },
    );
  }

  /** REQ-006 BR-3: the time between start and finish. */
  protected elapsed(startedAt: string | null, doneAt: string | null): string {
    if (!startedAt || !doneAt) return '—';
    const total = Math.max(0, Math.round((new Date(doneAt).getTime() - new Date(startedAt).getTime()) / 60_000));
    return this.i18n
      .t('tasks.elapsedValue')
      .replace('{d}', String(Math.floor(total / 1440)))
      .replace('{h}', String(Math.floor((total % 1440) / 60)))
      .replace('{m}', String(total % 60));
  }

  protected waitingFor(k: TicketDetail): string {
    return this.i18n.t('tasks.waitingTransferTo').replace('{name}', k.transferTo?.name ?? '');
  }

  protected async openAdd(): Promise<void> {
    this.addDraft = [];
    this.errorCode.set(null);
    this.adding.set(true);
    if (!this.addView.ready()) {
      await this.addView.load(
        () => firstValueFrom(this.http.get<{ members: MemberOption[] }>('/api/members')),
        (r) => this.members.set(r.members),
      );
    }
  }

  protected saveAdd(): Promise<void> {
    return this.act(() => firstValueFrom(this.http.post(`/api/tasks/${this.id()}/tickets`, { assigneeUserIds: this.addDraft })), () => this.adding.set(false));
  }

  protected markDone(): Promise<void> {
    return this.act(() => firstValueFrom(this.http.post(`/api/tasks/${this.id()}/mark-done`, {})), () => this.markingDone.set(false));
  }

  protected openEdit(): void {
    const t = this.task()!;
    this.taskDraft = { title: t.title, details: t.details, priority: t.priority, dueAt: isoToLocal(t.dueAt) };
    this.errorCode.set(null);
    this.fieldCodes.set({});
    this.editing.set(true);
  }

  protected saveEdit(): Promise<void> {
    const body = this.changedFields();
    if (Object.keys(body).length === 0) {
      this.editing.set(false);
      return Promise.resolve();
    }
    return this.act(() => firstValueFrom(this.http.patch(`/api/tasks/${this.id()}`, body)), () => this.editing.set(false));
  }

  protected async showRevision(n: number): Promise<void> {
    this.revision.set(null);
    this.revisionAsked.set(n);
    await this.revisionView.load(
      () => firstValueFrom(this.http.get<{ revision: Revision }>(`/api/tasks/${this.id()}/revisions/${n}`)),
      (r) => this.revision.set(r.revision),
    );
  }

  protected closeRevision(): void {
    this.revisionAsked.set(null);
    this.revision.set(null);
  }

  protected revisionsBefore(): number[] {
    const n = this.task()?.revision ?? 1;
    return Array.from({ length: n - 1 }, (_, i) => n - 1 - i);
  }

  protected nameOf(userId: unknown): string {
    return typeof userId === 'string' ? (this.people()[userId] ?? '') : '';
  }

  protected assigneeOf(ticketId: string | null): string {
    return ticketId ? (this.tickets().find((t) => t.id === ticketId)?.assignee.name ?? '') : '';
  }

  protected historyText(h: TaskHistoryEntry): string {
    const label = this.i18n.t(('taskHistory.' + h.action) as never);
    const d = h.details as { minutes?: number; reason?: string; from?: string; to?: string; revision?: number; solution?: string; note?: string };
    const parts = [label];
    if (h.ticketId && h.action !== 'REASSIGNED' && h.action !== 'TRANSFER_ACCEPTED') parts.push(`(${this.assigneeOf(h.ticketId)})`);
    if (h.action === 'ESTIMATED' && typeof d.minutes === 'number') parts.push(this.duration(d.minutes));
    if (h.action === 'REASSIGNED' || h.action === 'TRANSFER_ACCEPTED') parts.push(`${this.nameOf(d.from)} → ${this.nameOf(d.to)}`);
    if (h.action === 'TRANSFER_REQUESTED') parts.push(`→ ${this.nameOf(d.to)}`);
    if (d.solution) parts.push(`: ${d.solution}`);
    if (d.note) parts.push(`: ${d.note}`);
    if ((h.action === 'EDITED' || h.action === 'RESENT') && d.revision) parts.push(`${this.i18n.t('tasks.revision')} ${d.revision}`);
    if (d.reason) parts.push(`: ${d.reason}`);
    return parts.join(' ');
  }
}
