import { Component, computed, inject, input, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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
import { FillRowsDirective, SkeletonRowComponent } from './table-skeleton';
import { NewTaskDialogComponent } from './new-task-dialog.component';
import { hours, LEVEL_SEVERITY, type ProjectWorkload } from './workload.model';
import { STATUS_SEVERITY, type HistoryEntry, type MemberOption, type Project, type StatusAction } from './projects.model';

/**
 * Project details (REQ-004): fields, positions, status buttons, archive and history. What the caller may do comes
 * from the API (`rights`): details and positions for creator, owner, admin; status and archive for owner, managers,
 * admins and executives (BR-3).
 */
@Component({
  selector: 'app-project-detail',
  imports: [DatePipe, FormsModule, RouterLink, ButtonModule, DialogModule, InputTextModule, MultiSelectModule, SelectModule, TagModule, NewTaskDialogComponent, SkeletonComponent, LoadFailedComponent, SkeletonRowComponent, FillRowsDirective],
  templateUrl: './project-detail.component.html',
})
export class ProjectDetailComponent implements OnInit {
  /** Route parameter (withComponentInputBinding). */
  readonly id = input.required<string>();
  protected readonly i18n = inject(I18nService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  protected severityOf(status: string) {
    return STATUS_SEVERITY[status as keyof typeof STATUS_SEVERITY];
  }
  protected readonly actions: StatusAction[] = ['PUBLISH', 'HOLD', 'CLOSE'];

  protected readonly project = signal<Project | null>(null);
  protected readonly history = signal<HistoryEntry[]>([]);
  protected readonly members = signal<MemberOption[]>([]);
  protected readonly people = computed(() =>
    this.members()
      .filter((m) => m.status === 'ACTIVE')
      .map((m) => ({ label: `${m.name} (${m.email})`, value: m.userId })),
  );
  private readonly errorCode = signal<string | null>(null);
  private readonly fieldCodes = signal<Record<string, string>>({});
  protected readonly error = computed(() => (this.errorCode() ? this.i18n.code('error', this.errorCode()!) : ''));
  protected readonly saved = signal(false);
  /** REQ-005: open a Task here; closing with open Tasks asks first (BR-27). */
  protected readonly creatingTask = signal(false);
  protected readonly closeWarning = signal<number | null>(null);

  // dialogs
  protected readonly editing = signal(false);
  protected readonly editingPositions = signal(false);
  protected draft = { name: '', description: '', startDate: '', code: '' };
  protected posDraft = { owner: null as string | null, managers: [] as string[], seniors: [] as string[] };

  async ngOnInit(): Promise<void> {
    await this.reload();
  }

  /** Details and history load as one part (REQ-014 BR-2); reloads show the skeleton (BR-12). */
  protected readonly view = loadable();
  /** The workload table is a table of its own: real header with skeleton rows (REQ-014 BR-1, BR-3). */
  protected readonly workloadView = loadable();
  /** People for the positions dialog (REQ-014 S3). */
  protected readonly peopleView = loadable();

  private async reload(): Promise<void> {
    await Promise.all([
      this.view.load(
        () => firstValueFrom(this.http.get<{ project: Project; history: HistoryEntry[] }>(`/api/projects/${this.id()}`)),
        (r) => {
          this.project.set(r.project);
          this.history.set(r.history);
        },
      ),
      this.workloadView.load(
        () => firstValueFrom(this.http.get<ProjectWorkload>(`/api/workload/projects/${this.id()}`)),
        (w) => this.workload.set(w),
      ),
    ]);
  }

  /** REQ-007 BR-14, BR-15: people with unfinished Tickets here, and Task counts by status. */
  protected readonly workload = signal<ProjectWorkload | null>(null);
  protected readonly hours = hours;
  protected levelSeverity(level: string) {
    return LEVEL_SEVERITY[level as keyof typeof LEVEL_SEVERITY];
  }
  protected taskCounts(): { status: string; count: number }[] {
    return Object.entries(this.workload()?.taskCounts ?? {}).map(([status, count]) => ({ status, count }));
  }

  private async loadMembers(): Promise<void> {
    if (this.peopleView.ready()) return;
    await this.peopleView.load(
      () => firstValueFrom(this.http.get<{ members: MemberOption[] }>('/api/members')),
      (r) => this.members.set(r.members),
    );
  }

  protected fieldError(field: string): string {
    const code = this.fieldCodes()[field];
    return code ? this.i18n.code('field', code) : '';
  }

  private async act(request: Promise<unknown>, after?: () => void): Promise<void> {
    this.errorCode.set(null);
    this.fieldCodes.set({});
    this.saved.set(false);
    try {
      await request;
      after?.();
      this.saved.set(true);
    } catch (err) {
      const e = apiError(err);
      this.fieldCodes.set(e.details?.fields ?? {});
      this.errorCode.set(e.code === 'VALIDATION_FAILED' ? null : e.code);
    }
    await this.reload();
  }

  protected async status(action: StatusAction): Promise<void> {
    if (action === 'CLOSE' && this.closeWarning() === null) {
      const r = await firstValueFrom(this.http.get<{ openTasks: number }>(`/api/tasks/open-count?projectId=${this.id()}`));
      if (r.openTasks > 0) {
        this.closeWarning.set(r.openTasks);
        return;
      }
    }
    this.closeWarning.set(null);
    return this.act(firstValueFrom(this.http.post(`/api/projects/${this.id()}/status`, { action })));
  }

  protected closeWarningText(): string {
    return this.i18n.t('tasks.closeWarning').replace('{n}', String(this.closeWarning() ?? 0));
  }

  protected opensTasks(): boolean {
    const p = this.project();
    return !!p && !p.archived && (p.status === 'IN_DEVELOPMENT' || p.status === 'ACTIVE');
  }

  protected async taskCreated(taskId: string): Promise<void> {
    await this.router.navigate(['/tasks', taskId]);
  }

  protected archive(): Promise<void> {
    return this.act(firstValueFrom(this.http.post(`/api/projects/${this.id()}/archive`, {})));
  }

  protected restore(): Promise<void> {
    return this.act(firstValueFrom(this.http.post(`/api/projects/${this.id()}/restore`, {})));
  }

  protected openEdit(): void {
    const p = this.project()!;
    this.draft = { name: p.name, description: p.description ?? '', startDate: p.startDate, code: p.code };
    this.fieldCodes.set({});
    this.errorCode.set(null);
    this.editing.set(true);
  }

  protected saveEdit(): Promise<void> {
    return this.act(firstValueFrom(this.http.patch(`/api/projects/${this.id()}`, this.draft)), () => this.editing.set(false));
  }

  protected async openPositions(): Promise<void> {
    const p = this.project()!;
    this.posDraft = { owner: p.owner?.userId ?? null, managers: p.managers.map((m) => m.userId), seniors: p.seniors.map((m) => m.userId) };
    this.errorCode.set(null);
    this.editingPositions.set(true);
    await this.loadMembers();
  }

  protected async savePositions(): Promise<void> {
    const p = this.project()!;
    const calls: Promise<unknown>[] = [];
    const run = async () => {
      if (this.posDraft.owner && this.posDraft.owner !== p.owner?.userId) {
        await firstValueFrom(this.http.put(`/api/projects/${this.id()}/owner`, { userId: this.posDraft.owner }));
      }
      await firstValueFrom(this.http.put(`/api/projects/${this.id()}/positions`, { managers: this.posDraft.managers, seniors: this.posDraft.seniors }));
    };
    calls.push(run());
    await this.act(Promise.all(calls), () => this.editingPositions.set(false));
  }

  protected names(list: { name: string }[]): string {
    return list.length ? list.map((m) => m.name).join(', ') : '—';
  }

  protected historyText(h: HistoryEntry): string {
    const label = this.i18n.t(('history.' + h.action) as never);
    const d = h.details as { from?: string; to?: string };
    if (h.action === 'STATUS_CHANGED' && d.from && d.to) {
      return `${label}: ${this.i18n.t(('status.' + d.from) as never)} → ${this.i18n.t(('status.' + d.to) as never)}`;
    }
    return label;
  }
}
