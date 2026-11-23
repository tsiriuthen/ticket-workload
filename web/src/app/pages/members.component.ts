import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { TabsModule } from 'primeng/tabs';
import { NgTemplateOutlet } from '@angular/common';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { apiError } from '../core/http';
import { initials } from '../core/initials';
import { I18nService } from '../core/i18n.service';
import { isManager, SessionService, type MemberStatus, type OrgRoles } from '../core/session.service';
import { browserTimeZone, formatDate } from '../core/trial';
import { RoleBadgesComponent } from './role-badges.component';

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
 */
@Component({
  selector: 'app-members',
  imports: [FormsModule, NgTemplateOutlet, RoleBadgesComponent, ButtonModule, DialogModule, InputTextModule, TableModule, TabsModule],
  templateUrl: './members.component.html',
})
export class MembersComponent implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly session = inject(SessionService);
  private readonly http = inject(HttpClient);
  private readonly timeZone = browserTimeZone();

  protected readonly members = signal<Member[]>([]);
  protected readonly pending = signal<PendingInvitation[]>([]);
  private readonly teams = signal<{ id: string; name: string }[]>([]);
  /** The team the caller heads, if any (REQ-003 BR-13). */
  protected readonly headsTeam = signal<string | null>(null);
  protected readonly manager = computed(() => isManager(this.session.organization()));
  private readonly errorCode = signal<string | null>(null);
  private readonly inviteErrorCode = signal<{ kind: 'error' | 'field'; code: string } | null>(null);
  private readonly noticeKey = signal<'members.roleChanged' | 'invite.sent' | 'chart.saved' | null>(null);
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

  private async reload(): Promise<void> {
    const list = await firstValueFrom(this.http.get<{ members: Member[] }>('/api/members'));
    this.members.set(list.members);
    const chart = await firstValueFrom(
      this.http.get<{ teams: { id: string; name: string }[]; members: { email: string; headsTeamId: string | null }[] }>('/api/org-chart'),
    );
    this.teams.set(chart.teams);
    this.headsTeam.set(chart.members.find((m) => m.email === this.session.session()?.email)?.headsTeamId ?? null);
    if (this.manager()) {
      const inv = await firstValueFrom(this.http.get<{ invitations: PendingInvitation[] }>('/api/invitations'));
      this.pending.set(inv.invitations);
    }
  }

  protected initialsOf(name: string): string {
    return initials(name);
  }

  protected teamName(teamId: string | null): string {
    return teamId ? (this.teams().find((t) => t.id === teamId)?.name ?? '') : '';
  }

  /** The member whose details are open (read-only, everyone). */
  protected readonly viewing = signal<Member | null>(null);
  /** The member being edited in the dialog, and the dialog's draft values. */
  protected readonly editing = signal<Member | null>(null);
  protected readonly saving = signal(false);
  protected draftAdmin = false;
  protected draftExecutive = false;
  protected draftHours: number | string | null = null;

  protected openEdit(m: Member): void {
    this.clearMessages();
    this.loadDraft(m);
    this.editing.set(m);
  }

  protected closeEdit(): void {
    this.editing.set(null);
    this.errorCode.set(null);
  }

  private loadDraft(m: Member): void {
    this.draftAdmin = m.roles.admin;
    this.draftExecutive = m.roles.executive;
    this.draftHours = m.hoursPerDay;
  }

  /** Re-read the list and point the dialog at the fresh copy of the member (or close it if they are gone). */
  private async reloadEditing(): Promise<void> {
    const id = this.editing()?.userId;
    await this.reload();
    const fresh = this.members().find((x) => x.userId === id) ?? null;
    this.editing.set(fresh);
    if (fresh) this.loadDraft(fresh);
  }

  /** Save roles, then hours. A refusal (e.g. last active admin, BR-5; hours 1–24, REQ-003 BR-15) keeps the dialog open. */
  protected async save(): Promise<void> {
    const m = this.editing();
    if (!m) return;
    this.clearMessages();
    this.saving.set(true);
    const roles: { admin?: boolean; executive?: boolean } = {};
    if (this.draftAdmin !== m.roles.admin) roles.admin = this.draftAdmin;
    if (this.draftExecutive !== m.roles.executive) roles.executive = this.draftExecutive;
    // Send the number as typed; the API decides whether it is a whole number from 1 to 24.
    const hours = this.draftHours === '' || this.draftHours === null ? null : Number(this.draftHours);
    try {
      if (Object.keys(roles).length) await firstValueFrom(this.http.patch(`/api/members/${m.userId}/roles`, roles));
      if (hours !== m.hoursPerDay) await firstValueFrom(this.http.put(`/api/members/${m.userId}/hours`, { hoursPerDay: hours }));
      // REQ-002 BR-7: new roles take effect the next time that member chooses the organisation.
      this.noticeKey.set(Object.keys(roles).length ? 'members.roleChanged' : 'chart.saved');
      this.editing.set(null);
      await this.reload();
    } catch (err) {
      this.errorCode.set(apiError(err).code);
      await this.reloadEditing();
    } finally {
      this.saving.set(false);
    }
  }

  private clearMessages(): void {
    this.errorCode.set(null);
    this.inviteErrorCode.set(null);
    this.noticeKey.set(null);
  }

  /** Make inactive or active again, straight from the dialog; a refusal (BR-5, REQ-003 BR-9) keeps it open. */
  protected async setStatus(m: Member, action: 'inactivate' | 'activate'): Promise<void> {
    this.clearMessages();
    try {
      await firstValueFrom(this.http.post(`/api/members/${m.userId}/${action}`, {}));
      this.noticeKey.set('chart.saved');
      this.editing.set(null);
      await this.reload();
    } catch (err) {
      this.errorCode.set(apiError(err).code);
      await this.reloadEditing();
    }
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
