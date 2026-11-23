import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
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
  imports: [FormsModule, RoleBadgesComponent, ButtonModule, InputTextModule, TableModule],
  template: `
    <section class="card">
      <h1>{{ i18n.t('members.title') }} · {{ session.organization()?.organizationName }}</h1>
      @if (notice()) { <p class="muted" data-testid="members-notice">{{ notice() }}</p> }
      @if (error()) { <p class="error" data-testid="members-error">{{ error() }}</p> }

      <p-table [value]="members()" dataKey="userId" data-testid="members-table" styleClass="members-table" [tableStyle]="{ 'min-width': '64rem' }">
          <ng-template #header>
            <tr>
              <th pSortableColumn="name">{{ i18n.t('members.name') }} <p-sortIcon field="name" /></th>
              <th>{{ i18n.t('members.roles') }}</th>
              <th>{{ i18n.t('members.status') }}</th>
              <th>{{ i18n.t('members.team') }}</th>
              <th>{{ i18n.t('members.hours') }}</th>
              @if (manager()) { <th>{{ i18n.t('members.manage') }}</th> }
            </tr>
          </ng-template>
          <ng-template #body let-m>
              <tr [attr.data-testid]="'member-' + m.email">
                <td><span class="person-cell"><span class="avatar" aria-hidden="true">{{ initialsOf(m.name) }}</span><span><span class="name">{{ m.name }}</span><span class="email">{{ m.email }}</span><span class="email">{{ m.phone }}</span></span></span></td>
                <td><app-role-badges [admin]="m.roles.admin" [executive]="m.roles.executive" /></td>
                <td [attr.data-testid]="'status-' + m.email">{{ i18n.t(m.status === 'ACTIVE' ? 'status.active' : 'status.inactive') }}</td>
                <td [attr.data-testid]="'team-' + m.email">{{ teamName(m.teamId) }}</td>
                <td>
                  @if (manager()) {
                    <span class="row">
                      <input pInputText #hours class="hours" type="number" min="1" max="24" step="1" [value]="m.hoursPerDay" [attr.data-testid]="'hours-' + m.email" [attr.aria-label]="i18n.t('members.hours')" />
                      <button pButton type="button" size="small" severity="secondary" [outlined]="true" [attr.data-testid]="'save-hours-' + m.email" (click)="setHours(m, hours)">{{ i18n.t('members.saveHours') }}</button>
                    </span>
                  } @else {
                    <span [attr.data-testid]="'hours-' + m.email">{{ m.hoursPerDay }}</span>
                  }
                </td>
                @if (manager()) {
                  <td class="manage">
                    <label class="checkbox"><input type="checkbox" checked disabled [attr.data-testid]="'employee-' + m.email" /> {{ i18n.t('role.employee') }}</label>
                    <label class="checkbox"><input type="checkbox" [checked]="m.roles.admin" [attr.data-testid]="'admin-' + m.email" (change)="setRole(m, 'admin', $any($event.target))" /> {{ i18n.t('role.admin') }}</label>
                    <label class="checkbox"><input type="checkbox" [checked]="m.roles.executive" [attr.data-testid]="'executive-' + m.email" (change)="setRole(m, 'executive', $any($event.target))" /> {{ i18n.t('role.executive') }}</label>
                    @if (m.status === 'ACTIVE') {
                      <button pButton type="button" size="small" severity="danger" [text]="true" [attr.data-testid]="'inactivate-' + m.email" (click)="setStatus(m, 'inactivate')">{{ i18n.t('members.inactivate') }}</button>
                    } @else {
                      <button pButton type="button" size="small" severity="success" [text]="true" [attr.data-testid]="'activate-' + m.email" (click)="setStatus(m, 'activate')">{{ i18n.t('members.activate') }}</button>
                    }
                  </td>
                }
              </tr>
          </ng-template>
      </p-table>
    </section>

    @if (manager() || headsTeam()) {
      <section class="card narrow">
        <h2>{{ i18n.t('invite.title') }}</h2>
        <form (ngSubmit)="invite()" novalidate>
          <label>{{ i18n.t('signup.email') }} <input pInputText type="email" name="inviteEmail" data-testid="invite-email" [(ngModel)]="inviteEmail" /></label>
          @if (manager()) {
            <p class="muted">{{ i18n.t('invite.employeeAlways') }}</p>
            <label class="checkbox"><input type="checkbox" name="inviteAdmin" data-testid="invite-admin" [(ngModel)]="inviteAdmin" /> {{ i18n.t('role.admin') }}</label>
            <label class="checkbox"><input type="checkbox" name="inviteExecutive" data-testid="invite-executive" [(ngModel)]="inviteExecutive" /> {{ i18n.t('role.executive') }}</label>
          } @else {
            <p class="muted" data-testid="invite-head-hint">{{ i18n.t('invite.headHint') }} ({{ teamName(headsTeam()) }})</p>
          }
          <p class="muted">{{ i18n.t('invite.noEmailSent') }}</p>
          @if (inviteError()) { <p class="error" data-testid="invite-error">{{ inviteError() }}</p> }
          <button pButton type="submit" data-testid="invite-submit">{{ i18n.t('invite.submit') }}</button>
        </form>
      </section>
    }

    @if (manager()) {
      <section class="card narrow">

        <h2>{{ i18n.t('invite.pendingTitle') }}</h2>
        @if (pending().length === 0) { <p class="muted" data-testid="pending-empty">{{ i18n.t('invite.pendingEmpty') }}</p> }
        <ul class="org-list" data-testid="pending-list">
          @for (p of pending(); track p.id) {
            <li class="invitation" [attr.data-testid]="'pending-' + p.email">
              <div>
                <strong>{{ p.email }}</strong>
                <app-role-badges [admin]="p.roles.admin" [executive]="p.roles.executive" />
                <div class="muted">{{ i18n.t('invite.expires') }}: {{ date(p.expiresAt) }}</div>
              </div>
              <button pButton type="button" size="small" severity="secondary" [outlined]="true" [attr.data-testid]="'cancel-' + p.email" (click)="cancel(p.id)">{{ i18n.t('invite.cancel') }}</button>
            </li>
          }
        </ul>
      </section>
    }
  `,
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

  protected async setHours(m: Member, input: HTMLInputElement): Promise<void> {
    this.clearMessages();
    // Send the number as typed; the API decides whether it is a whole number from 1 to 24 (BR-15).
    const value = input.value.trim() === '' ? null : Number(input.value);
    try {
      await firstValueFrom(this.http.put(`/api/members/${m.userId}/hours`, { hoursPerDay: value }));
      this.noticeKey.set('chart.saved');
    } catch (err) {
      this.errorCode.set(apiError(err).code);
      input.value = String(m.hoursPerDay);
    }
    await this.reload();
  }

  private clearMessages(): void {
    this.errorCode.set(null);
    this.inviteErrorCode.set(null);
    this.noticeKey.set(null);
  }

  protected async setRole(m: Member, role: 'admin' | 'executive', box: HTMLInputElement): Promise<void> {
    this.clearMessages();
    const value = box.checked;
    try {
      await firstValueFrom(this.http.patch(`/api/members/${m.userId}/roles`, { [role]: value }));
      // BR-7: the member gets the new rights the next time they choose the organisation.
      this.noticeKey.set('members.roleChanged');
    } catch (err) {
      this.errorCode.set(apiError(err).code);
      // The change was refused (e.g. last active admin, BR-5): put the box back, because reloading the same
      // data does not reset a checkbox the user toggled.
      box.checked = !value;
    }
    await this.reload();
  }

  protected async setStatus(m: Member, action: 'inactivate' | 'activate'): Promise<void> {
    this.clearMessages();
    try {
      await firstValueFrom(this.http.post(`/api/members/${m.userId}/${action}`, {}));
    } catch (err) {
      this.errorCode.set(apiError(err).code);
    }
    await this.reload();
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
