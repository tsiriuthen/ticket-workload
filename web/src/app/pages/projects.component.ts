import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { apiError } from '../core/http';
import { I18nService } from '../core/i18n.service';
import { isManager, SessionService } from '../core/session.service';
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { SkeletonComponent } from './skeleton.component';
import { FillRowsDirective, SkeletonRowComponent } from './table-skeleton';
import { STATUS_SEVERITY, type MemberOption, type Project } from './projects.model';

/**
 * Projects of the chosen organisation (REQ-004). Every active member sees every project (BR-2); archived ones
 * are in their own tab. Executives and admins create projects (BR-3) with name, start date and owner (BR-4).
 */
@Component({
  selector: 'app-projects',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, ButtonModule, DialogModule, InputTextModule, SelectModule, TableModule, TabsModule, TagModule, FillRowsDirective, SkeletonRowComponent, SkeletonComponent, LoadFailedComponent],
  templateUrl: './projects.component.html',
})
export class ProjectsComponent implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly session = inject(SessionService);
  private readonly http = inject(HttpClient);
  protected severityOf(status: string) {
    return STATUS_SEVERITY[status as keyof typeof STATUS_SEVERITY];
  }

  protected tab: string | number = 'list';
  protected readonly projects = signal<Project[]>([]);
  protected readonly archived = signal<Project[]>([]);
  protected readonly members = signal<MemberOption[]>([]);
  /** Both tabs load as one part (REQ-014 BR-1, design T1); the owner list in the create dialog is its own part (S3). */
  protected readonly view = loadable();
  protected readonly ownersView = loadable();
  protected readonly canCreate = computed(() => isManager(this.session.organization()));
  protected readonly ownerOptions = computed(() =>
    this.members()
      .filter((m) => m.status === 'ACTIVE')
      .map((m) => ({ label: `${m.name} (${m.email})`, value: m.userId })),
  );

  // create dialog
  protected readonly creating = signal(false);
  protected draft = { name: '', startDate: '', ownerUserId: null as string | null, description: '', code: '' };
  private readonly fieldCodes = signal<Record<string, string>>({});
  private readonly errorCode = signal<string | null>(null);
  protected readonly formError = computed(() => (this.errorCode() ? this.i18n.code('error', this.errorCode()!) : ''));

  async ngOnInit(): Promise<void> {
    await this.reload();
  }

  private reload(): Promise<void> {
    return this.view.load(
      () =>
        Promise.all([
          firstValueFrom(this.http.get<{ projects: Project[] }>('/api/projects')),
          firstValueFrom(this.http.get<{ projects: Project[] }>('/api/projects?archived=true')),
        ]),
      ([list, arch]) => {
        this.projects.set(list.projects);
        this.archived.set(arch.projects);
      },
    );
  }

  protected fieldError(field: string): string {
    const code = this.fieldCodes()[field];
    return code ? this.i18n.code('field', code) : '';
  }

  protected async openCreate(): Promise<void> {
    this.draft = { name: '', startDate: '', ownerUserId: null, description: '', code: '' };
    this.fieldCodes.set({});
    this.errorCode.set(null);
    this.creating.set(true);
    if (!this.ownersView.ready()) {
      await this.ownersView.load(
        () => firstValueFrom(this.http.get<{ members: MemberOption[] }>('/api/members')),
        (r) => this.members.set(r.members),
      );
    }
  }

  protected async create(): Promise<void> {
    this.fieldCodes.set({});
    this.errorCode.set(null);
    const body: Record<string, unknown> = { name: this.draft.name, startDate: this.draft.startDate, ownerUserId: this.draft.ownerUserId ?? '' };
    if (this.draft.description.trim()) body['description'] = this.draft.description;
    if (this.draft.code.trim()) body['code'] = this.draft.code;
    try {
      await firstValueFrom(this.http.post('/api/projects', body));
      this.creating.set(false);
      this.tab = 'list';
      await this.reload();
    } catch (err) {
      const e = apiError(err);
      this.fieldCodes.set(e.details?.fields ?? {});
      this.errorCode.set(e.code === 'VALIDATION_FAILED' ? null : e.code);
    }
  }
}
