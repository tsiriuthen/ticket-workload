import { Component, computed, inject, input, model, output, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { apiError } from '../core/http';
import { I18nService } from '../core/i18n.service';
import { SessionService } from '../core/session.service';
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { SkeletonComponent } from './skeleton.component';
import { OverloadWarningComponent } from './overload-warning.component';
import type { MemberOption, Project } from './projects.model';
import { localToIso, PRIORITIES } from './tasks.model';

/**
 * Open a Task (REQ-005 BR-1 to BR-7): title, details and priority required, an optional due date and time, and one
 * or more active assignees other than the caller. With `projectId` the project is fixed (from the project details);
 * without it the caller picks one of the projects that open Tasks (from Todo).
 */
@Component({
  selector: 'app-new-task-dialog',
  imports: [FormsModule, ButtonModule, DialogModule, InputTextModule, MultiSelectModule, SelectModule, OverloadWarningComponent, SkeletonComponent, LoadFailedComponent],
  templateUrl: './new-task-dialog.component.html',
})
export class NewTaskDialogComponent {
  readonly visible = model(false);
  readonly projectId = input<string | null>(null);
  readonly created = output<string>();

  protected readonly i18n = inject(I18nService);
  private readonly session = inject(SessionService);
  private readonly http = inject(HttpClient);

  protected readonly projects = signal<{ label: string; value: string }[]>([]);
  private readonly members = signal<MemberOption[]>([]);
  protected readonly people = computed(() => {
    const me = this.session.session()?.email?.toLowerCase();
    return this.members()
      .filter((m) => m.status === 'ACTIVE' && m.email.toLowerCase() !== me) // BR-6: not the Requester
      .map((m) => ({ label: `${m.name} (${m.email})`, value: m.userId }));
  });
  /** Names for the overload warning (REQ-007 BR-8). */
  protected readonly names = computed(() => Object.fromEntries(this.members().map((m) => [m.userId, m.name])));
  protected readonly priorities = computed(() => PRIORITIES.map((p) => ({ label: this.i18n.t(`priority.${p}`), value: p })));
  private readonly errorCode = signal<string | null>(null);
  private readonly fieldCodes = signal<Record<string, string>>({});
  protected readonly error = computed(() => (this.errorCode() ? this.i18n.code('error', this.errorCode()!) : ''));
  protected readonly sending = signal(false);

  protected draft = this.empty();

  private empty() {
    return { projectId: null as string | null, title: '', details: '', priority: 'NORMAL', dueAt: '', assigneeUserIds: [] as string[] };
  }

  /** Called when the dialog opens: load members and, without a fixed project, the projects that open Tasks. */
  protected async onShow(): Promise<void> {
    this.draft = this.empty();
    this.draft.projectId = this.projectId();
    this.errorCode.set(null);
    this.fieldCodes.set({});
    await this.view.load(
      async () => {
        const m = await firstValueFrom(this.http.get<{ members: MemberOption[] }>('/api/members'));
        const p = this.projectId() ? null : await firstValueFrom(this.http.get<{ projects: Project[] }>('/api/projects'));
        return { m, p };
      },
      ({ m, p }) => {
        this.members.set(m.members);
        if (p) {
          this.projects.set(
            p.projects.filter((x) => x.status === 'IN_DEVELOPMENT' || x.status === 'ACTIVE').map((x) => ({ label: `${x.code} ${x.name}`, value: x.id })),
          );
        }
      },
    );
  }

  /** The people and project lists (REQ-014 BR-2). */
  protected readonly view = loadable();

  protected fieldError(field: string): string {
    const code = this.fieldCodes()[field];
    return code ? this.i18n.code('field', code) : '';
  }

  protected async submit(): Promise<void> {
    if (this.sending()) return; // design T6: no double send
    this.errorCode.set(null);
    this.fieldCodes.set({});
    if (!this.draft.projectId) {
      this.fieldCodes.set({ projectId: 'REQUIRED' });
      return;
    }
    this.sending.set(true);
    try {
      const body = { ...this.draft, dueAt: localToIso(this.draft.dueAt) };
      const r = await firstValueFrom(this.http.post<{ task: { id: string } }>('/api/tasks', body));
      this.visible.set(false);
      this.created.emit(r.task.id);
    } catch (err) {
      const e = apiError(err);
      this.fieldCodes.set(e.details?.fields ?? {});
      this.errorCode.set(e.code === 'VALIDATION_FAILED' ? null : e.code);
    } finally {
      this.sending.set(false);
    }
  }
}
