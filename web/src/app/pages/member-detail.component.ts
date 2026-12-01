import { Component, computed, inject, input, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { apiError } from '../core/http';
import { initials } from '../core/initials';
import { I18nService } from '../core/i18n.service';
import { isManager, SessionService, type MemberStatus, type OrgRoles } from '../core/session.service';
import { RoleBadgesComponent } from './role-badges.component';
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { SkeletonComponent } from './skeleton.component';
import { TICKET_SEVERITY } from './tasks.model';
import { hours, LEVEL_SEVERITY, type MemberWorkload } from './workload.model';

interface Member {
  userId: string;
  name: string;
  email: string;
  phone: string;
  roles: OrgRoles & { employee: true };
  status: MemberStatus;
  teamId: string | null;
  hoursPerDay: number;
}

/**
 * Member page (REQ-007 BR-12, BR-13): contact, roles, team, hours per day, workload, unfinished and done Tickets.
 * Every active member can open it; admins and executives edit roles, hours and status here, as they did in the
 * members dialog before (REQ-002 BR-6, REQ-003 BR-15). Task titles appear only for Tasks the viewer may open (S1).
 */
@Component({
  selector: 'app-member-detail',
  imports: [DatePipe, NgTemplateOutlet, FormsModule, RouterLink, ButtonModule, InputTextModule, TagModule, RoleBadgesComponent, SkeletonComponent, LoadFailedComponent],
  templateUrl: './member-detail.component.html',
})
export class MemberDetailComponent implements OnInit {
  /** Route parameter (withComponentInputBinding). */
  readonly userId = input.required<string>();
  protected readonly i18n = inject(I18nService);
  private readonly session = inject(SessionService);
  private readonly http = inject(HttpClient);
  protected readonly manager = computed(() => isManager(this.session.organization()));
  protected readonly member = signal<Member | null>(null);
  protected readonly work = signal<MemberWorkload | null>(null);
  protected readonly notFound = signal(false);
  private readonly errorCode = signal<string | null>(null);
  protected readonly error = computed(() => (this.errorCode() ? this.i18n.code('error', this.errorCode()!) : ''));
  /** Notice after a save, as the members dialog showed it (REQ-002 BR-7: new roles apply at the next choice). */
  protected readonly saved = signal<'members.roleChanged' | 'chart.saved' | null>(null);
  protected readonly saving = signal(false);
  protected readonly hours = hours;
  protected draftAdmin = false;
  protected draftExecutive = false;
  protected draftHours: number | string | null = null;

  protected levelSeverity(level: string) {
    return LEVEL_SEVERITY[level as keyof typeof LEVEL_SEVERITY];
  }
  protected ticketSeverity(s: string) {
    return TICKET_SEVERITY[s as keyof typeof TICKET_SEVERITY];
  }
  protected initialsOf(name: string): string {
    return initials(name);
  }

  async ngOnInit(): Promise<void> {
    await this.reload();
  }

  /** The member and their workload load as one part; a reload after saving shows the skeleton (REQ-014 BR-2, BR-12, AC-8). */
  protected readonly view = loadable();

  private reload(): Promise<void> {
    return this.view.load(
      async () => {
        const list = await firstValueFrom(this.http.get<{ members: Member[] }>('/api/members'));
        const m = list.members.find((x) => x.userId === this.userId()) ?? null;
        const work = m ? await firstValueFrom(this.http.get<MemberWorkload>(`/api/workload/members/${this.userId()}`)) : null;
        return { m, work };
      },
      ({ m, work }) => {
        if (!m) {
          this.notFound.set(true);
          return;
        }
        this.member.set(m);
        this.draftAdmin = m.roles.admin;
        this.draftExecutive = m.roles.executive;
        this.draftHours = m.hoursPerDay;
        this.work.set(work);
      },
    );
  }

  /** Save roles, then hours; a refusal (last active admin, hours 1–24) shows the error and keeps the values. */
  protected async save(): Promise<void> {
    const m = this.member()!;
    this.errorCode.set(null);
    this.saved.set(null);
    this.saving.set(true);
    const roles: { admin?: boolean; executive?: boolean } = {};
    if (this.draftAdmin !== m.roles.admin) roles.admin = this.draftAdmin;
    if (this.draftExecutive !== m.roles.executive) roles.executive = this.draftExecutive;
    const hoursPerDay = this.draftHours === '' || this.draftHours === null ? null : Number(this.draftHours);
    try {
      if (Object.keys(roles).length) await firstValueFrom(this.http.patch(`/api/members/${m.userId}/roles`, roles));
      if (hoursPerDay !== m.hoursPerDay) await firstValueFrom(this.http.put(`/api/members/${m.userId}/hours`, { hoursPerDay }));
      this.saved.set(Object.keys(roles).length ? 'members.roleChanged' : 'chart.saved');
    } catch (err) {
      this.errorCode.set(apiError(err).code);
    } finally {
      this.saving.set(false);
    }
    await this.reload();
  }

  protected async setStatus(action: 'inactivate' | 'activate'): Promise<void> {
    this.errorCode.set(null);
    this.saved.set(null);
    try {
      await firstValueFrom(this.http.post(`/api/members/${this.userId()}/${action}`, {}));
      this.saved.set('chart.saved');
    } catch (err) {
      this.errorCode.set(apiError(err).code);
    }
    await this.reload();
  }
}
