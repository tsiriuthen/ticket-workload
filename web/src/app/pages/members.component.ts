import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { apiError } from '../core/http';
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
 */
@Component({
  selector: 'app-members',
  imports: [FormsModule, RoleBadgesComponent],
  template: `
    <section class="card">
      <h1>{{ i18n.t('members.title') }} · {{ session.organization()?.organizationName }}</h1>
      @if (notice()) { <p class="muted" data-testid="members-notice">{{ notice() }}</p> }
      @if (error()) { <p class="error" data-testid="members-error">{{ error() }}</p> }

      <div class="table-wrap">
        <table class="members" data-testid="members-table">
          <thead>
            <tr>
              <th>{{ i18n.t('members.name') }}</th>
              <th>{{ i18n.t('members.roles') }}</th>
              <th>{{ i18n.t('signup.email') }}</th>
              <th>{{ i18n.t('signup.phone') }}</th>
              <th>{{ i18n.t('members.status') }}</th>
              @if (manager()) { <th>{{ i18n.t('members.manage') }}</th> }
            </tr>
          </thead>
          <tbody>
            @for (m of members(); track m.userId) {
              <tr [attr.data-testid]="'member-' + m.email">
                <td>{{ m.name }}</td>
                <td><app-role-badges [admin]="m.roles.admin" [executive]="m.roles.executive" /></td>
                <td>{{ m.email }}</td>
                <td>{{ m.phone }}</td>
                <td [attr.data-testid]="'status-' + m.email">{{ i18n.t(m.status === 'ACTIVE' ? 'status.active' : 'status.inactive') }}</td>
                @if (manager()) {
                  <td class="manage">
                    <label class="checkbox"><input type="checkbox" checked disabled [attr.data-testid]="'employee-' + m.email" /> {{ i18n.t('role.employee') }}</label>
                    <label class="checkbox"><input type="checkbox" [checked]="m.roles.admin" [attr.data-testid]="'admin-' + m.email" (change)="setRole(m, 'admin', $any($event.target))" /> {{ i18n.t('role.admin') }}</label>
                    <label class="checkbox"><input type="checkbox" [checked]="m.roles.executive" [attr.data-testid]="'executive-' + m.email" (change)="setRole(m, 'executive', $any($event.target))" /> {{ i18n.t('role.executive') }}</label>
                    @if (m.status === 'ACTIVE') {
                      <button type="button" class="secondary" [attr.data-testid]="'inactivate-' + m.email" (click)="setStatus(m, 'inactivate')">{{ i18n.t('members.inactivate') }}</button>
                    } @else {
                      <button type="button" class="secondary" [attr.data-testid]="'activate-' + m.email" (click)="setStatus(m, 'activate')">{{ i18n.t('members.activate') }}</button>
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>

    @if (manager()) {
      <section class="card narrow">
        <h2>{{ i18n.t('invite.title') }}</h2>
        <form (ngSubmit)="invite()" novalidate>
          <label>{{ i18n.t('signup.email') }} <input type="email" name="inviteEmail" data-testid="invite-email" [(ngModel)]="inviteEmail" /></label>
          <p class="muted">{{ i18n.t('invite.employeeAlways') }}</p>
          <label class="checkbox"><input type="checkbox" name="inviteAdmin" data-testid="invite-admin" [(ngModel)]="inviteAdmin" /> {{ i18n.t('role.admin') }}</label>
          <label class="checkbox"><input type="checkbox" name="inviteExecutive" data-testid="invite-executive" [(ngModel)]="inviteExecutive" /> {{ i18n.t('role.executive') }}</label>
          <p class="muted">{{ i18n.t('invite.noEmailSent') }}</p>
          @if (inviteError()) { <p class="error" data-testid="invite-error">{{ inviteError() }}</p> }
          <button type="submit" data-testid="invite-submit">{{ i18n.t('invite.submit') }}</button>
        </form>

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
              <button type="button" class="secondary" [attr.data-testid]="'cancel-' + p.email" (click)="cancel(p.id)">{{ i18n.t('invite.cancel') }}</button>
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
  protected readonly manager = computed(() => isManager(this.session.organization()));
  private readonly errorCode = signal<string | null>(null);
  private readonly inviteErrorCode = signal<{ kind: 'error' | 'field'; code: string } | null>(null);
  private readonly noticeKey = signal<'members.roleChanged' | 'invite.sent' | null>(null);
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
    if (this.manager()) {
      const inv = await firstValueFrom(this.http.get<{ invitations: PendingInvitation[] }>('/api/invitations'));
      this.pending.set(inv.invitations);
    }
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
