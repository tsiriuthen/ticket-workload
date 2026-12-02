import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { NgTemplateOutlet } from '@angular/common';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { apiError } from '../core/http';
import { initials } from '../core/initials';
import { I18nService } from '../core/i18n.service';
import { isManager, SessionService, type MemberStatus, type OrgRoles } from '../core/session.service';
import { browserTimeZone, formatDate } from '../core/trial';
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { RoleBadgesComponent } from './role-badges.component';
import { SkeletonComponent } from './skeleton.component';
import { FillRowsDirective, SkeletonRowComponent } from './table-skeleton';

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

interface PendingInvitation {
  id: string;
  email: string;
  roles: OrgRoles;
  expiresAt: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Members of the chosen organisation (REQ-002). Everyone sees the list (BR-19); admins and executives also
 * invite, cancel invitations, change roles and make members inactive or active again (BR-6).
 * REQ-003: the team and hours per day of each member (hours editable by admins and executives, BR-15), and the
 * invite form for team heads, who invite into their own team with the employee role only (BR-13).
 * REQ-007 (design T3): a name opens the member page, where details are shown and edited.
 */
@Component({
  selector: 'app-members',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, RoleBadgesComponent, ButtonModule, InputTextModule, TableModule, TabsModule, FillRowsDirective, SkeletonRowComponent, SkeletonComponent, LoadFailedComponent],
  templateUrl: './members.component.html',
})
export class MembersComponent implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly session = inject(SessionService);
  private readonly http = inject(HttpClient);
  private readonly timeZone = browserTimeZone();

  protected readonly members = signal<Member[]>([]);
  /** Members, OrgChart and invitations load as one part (REQ-014, design T1). */
  protected readonly view = loadable();
  protected readonly pending = signal<PendingInvitation[]>([]);
  private readonly teams = signal<{ id: string; name: string }[]>([]);
  /** The team the caller heads, if any (REQ-003 BR-13). */
  protected readonly headsTeam = signal<string | null>(null);
  protected readonly manager = computed(() => isManager(this.session.organization()));
  private readonly errorCode = signal<string | null>(null);
  private readonly inviteErrorCode = signal<{ kind: 'error' | 'field'; code: string } | null>(null);
  private readonly noticeKey = signal<'invite.sent' | null>(null);
  protected readonly error = computed(() => (this.errorCode() ? this.i18n.code('error', this.errorCode()!) : ''));
  protected readonly inviteError = computed(() => {
    const e = this.inviteErrorCode();
    return e ? this.i18n.code(e.kind, e.code) : '';
  });
  protected readonly notice = computed(() => (this.noticeKey() ? this.i18n.t(this.noticeKey()!) : ''));

  /** Which tab managers see: members of the organisation or pending invitations. */
  protected tab: string | number = 'members';
  protected inviteEmail = '';
  protected inviteAdmin = false;
  protected inviteExecutive = false;

  async ngOnInit(): Promise<void> {
    await this.reload();
  }

  protected date(instant: string): string {
    return formatDate(instant, this.i18n.locale(), this.timeZone);
  }

  /** Every reload, also after an action, shows the skeleton again (REQ-014 BR-12). */
  private reload(): Promise<void> {
    return this.view.load(
      async () => {
        const list = await firstValueFrom(this.http.get<{ members: Member[] }>('/api/members'));
        const chart = await firstValueFrom(
          this.http.get<{ teams: { id: string; name: string }[]; members: { email: string; headsTeamId: string | null }[] }>('/api/org-chart'),
        );
        const inv = this.manager() ? await firstValueFrom(this.http.get<{ invitations: PendingInvitation[] }>('/api/invitations')) : null;
        return { list, chart, inv };
      },
      ({ list, chart, inv }) => {
        this.members.set(list.members);
        this.teams.set(chart.teams);
        this.headsTeam.set(chart.members.find((m) => m.email === this.session.session()?.email)?.headsTeamId ?? null);
        if (inv) this.pending.set(inv.invitations);
      },
    );
  }

  protected initialsOf(name: string): string {
    return initials(name);
  }

  protected teamName(teamId: string | null): string {
    return teamId ? (this.teams().find((t) => t.id === teamId)?.name ?? '') : '';
  }

  private clearMessages(): void {
    this.errorCode.set(null);
    this.inviteErrorCode.set(null);
    this.noticeKey.set(null);
  }

  protected async invite(): Promise<void> {
    this.clearMessages();
    const email = this.inviteEmail.trim();
    if (!EMAIL.test(email)) {
      this.inviteErrorCode.set({ kind: 'field', code: email ? 'INVALID_EMAIL' : 'REQUIRED' });
      return;
    }
    try {
      await firstValueFrom(this.http.post('/api/invitations', { email, admin: this.inviteAdmin, executive: this.inviteExecutive }));
      this.inviteEmail = '';
      this.inviteAdmin = false;
      this.inviteExecutive = false;
      this.noticeKey.set('invite.sent');
      if (this.manager()) this.tab = 'pending'; // show the new invitation
    } catch (err) {
      this.inviteErrorCode.set({ kind: 'error', code: apiError(err).code });
    }
    await this.reload();
  }

  protected async cancel(id: string): Promise<void> {
    this.clearMessages();
    try {
      await firstValueFrom(this.http.delete(`/api/invitations/${id}`));
    } catch (err) {
      this.errorCode.set(apiError(err).code);
    }
    await this.reload();
  }
}
