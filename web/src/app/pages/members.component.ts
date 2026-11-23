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
  template: `
    <h1 class="page-title">{{ i18n.t('members.title') }} · {{ session.organization()?.organizationName }}</h1>

    @if (manager() || headsTeam()) {
      <section class="card invite-panel">
        <h2>{{ i18n.t('invite.title') }}</h2>
        <form class="invite-row" (ngSubmit)="invite()" novalidate>
          <input pInputText type="email" name="inviteEmail" data-testid="invite-email" [(ngModel)]="inviteEmail"
            [placeholder]="i18n.t('signup.email')" [attr.aria-label]="i18n.t('signup.email')" />
          @if (manager()) {
            <label class="checkbox"><input type="checkbox" name="inviteAdmin" data-testid="invite-admin" [(ngModel)]="inviteAdmin" /> {{ i18n.t('role.admin') }}</label>
            <label class="checkbox"><input type="checkbox" name="inviteExecutive" data-testid="invite-executive" [(ngModel)]="inviteExecutive" /> {{ i18n.t('role.executive') }}</label>
          }
          <button pButton type="submit" icon="pi pi-send" data-testid="invite-submit">{{ i18n.t('invite.submit') }}</button>
        </form>
        @if (inviteError()) { <p class="error" data-testid="invite-error">{{ inviteError() }}</p> }
        <p class="hint">
          @if (manager()) { {{ i18n.t('invite.employeeAlways') }} } @else {
            <span data-testid="invite-head-hint">{{ i18n.t('invite.headHint') }} ({{ teamName(headsTeam()) }})</span>
          }
          {{ i18n.t('invite.noEmailSent') }}
        </p>
      </section>
    }

    <section class="card">
      @if (notice()) { <p class="muted" data-testid="members-notice">{{ notice() }}</p> }
      @if (error() && !editing()) { <p class="error" data-testid="members-error">{{ error() }}</p> }

      <!-- Contact details stay out of the list and open per person (REQ-002 BR-19: every member can still see them). -->
      <p-dialog [visible]="!!viewing()" (visibleChange)="$event || viewing.set(null)" [modal]="true" [draggable]="false" [dismissableMask]="true"
        styleClass="member-dialog" [style]="{ width: '26rem', maxWidth: 'calc(100vw - 2rem)' }">
        <ng-template #header>
          @if (viewing(); as m) {
            <span class="person-cell"><span class="avatar avatar--lg" aria-hidden="true">{{ initialsOf(m.name) }}</span><span class="name">{{ m.name }}</span></span>
          }
        </ng-template>
        @if (viewing(); as m) {
          <dl class="detail-list" data-testid="member-detail">
            <dt><i class="pi pi-envelope" aria-hidden="true"></i>{{ i18n.t('signup.email') }}</dt><dd data-testid="detail-email">{{ m.email }}</dd>
            <dt><i class="pi pi-phone" aria-hidden="true"></i>{{ i18n.t('signup.phone') }}</dt><dd data-testid="detail-phone">{{ m.phone }}</dd>
            <dt><i class="pi pi-id-card" aria-hidden="true"></i>{{ i18n.t('members.roles') }}</dt><dd><app-role-badges [admin]="m.roles.admin" [executive]="m.roles.executive" /></dd>
            <dt><i class="pi pi-circle" aria-hidden="true"></i>{{ i18n.t('members.status') }}</dt>
            <dd><span class="status-dot" [class.inactive]="m.status !== 'ACTIVE'">{{ i18n.t(m.status === 'ACTIVE' ? 'status.active' : 'status.inactive') }}</span></dd>
            <dt><i class="pi pi-sitemap" aria-hidden="true"></i>{{ i18n.t('members.team') }}</dt><dd>{{ teamName(m.teamId) || '—' }}</dd>
            <dt><i class="pi pi-clock" aria-hidden="true"></i>{{ i18n.t('members.hours') }}</dt><dd>{{ m.hoursPerDay }}</dd>
          </dl>
        }
        <ng-template #footer>
          @if (manager() && viewing(); as m) {
            <button pButton type="button" icon="pi pi-pencil" severity="secondary" [outlined]="true" data-testid="detail-edit" (click)="viewing.set(null); openEdit(m)">{{ i18n.t('members.edit') }}</button>
          }
          <button pButton type="button" data-testid="detail-close" (click)="viewing.set(null)">{{ i18n.t('members.close') }}</button>
        </ng-template>
      </p-dialog>

      <p-dialog [visible]="!!editing()" (visibleChange)="$event || closeEdit()" [modal]="true" [draggable]="false" [dismissableMask]="true"
        styleClass="member-dialog" [style]="{ width: '28rem', maxWidth: 'calc(100vw - 2rem)' }">
        <ng-template #header>
          @if (editing(); as m) {
            <span class="person-cell"><span class="avatar avatar--lg" aria-hidden="true">{{ initialsOf(m.name) }}</span>
              <span><span class="name">{{ m.name }}</span><span class="email">{{ m.email }}</span><span class="email">{{ m.phone }}</span></span></span>
          }
        </ng-template>
        @if (editing(); as m) {
          <div class="dialog-body" data-testid="member-dialog">
            @if (error()) { <p class="error" data-testid="members-error">{{ error() }}</p> }
            <fieldset class="field-group">
              <legend>{{ i18n.t('members.roles') }}</legend>
              <label class="checkbox"><input type="checkbox" checked disabled [attr.data-testid]="'employee-' + m.email" /> {{ i18n.t('role.employee') }}</label>
              <label class="checkbox"><input type="checkbox" [(ngModel)]="draftAdmin" [attr.data-testid]="'admin-' + m.email" /> {{ i18n.t('role.admin') }}</label>
              <label class="checkbox"><input type="checkbox" [(ngModel)]="draftExecutive" [attr.data-testid]="'executive-' + m.email" /> {{ i18n.t('role.executive') }}</label>
            </fieldset>
            <label>{{ i18n.t('members.hours') }}
              <input pInputText class="hours" type="number" min="1" max="24" step="1" [(ngModel)]="draftHours" [attr.data-testid]="'hours-' + m.email" />
            </label>
            <div class="field-group">
              <span class="legend">{{ i18n.t('members.status') }}</span>
              <div class="status-row">
                <span class="status-dot" [class.inactive]="m.status !== 'ACTIVE'">{{ i18n.t(m.status === 'ACTIVE' ? 'status.active' : 'status.inactive') }}</span>
                @if (m.status === 'ACTIVE') {
                  <button pButton type="button" size="small" severity="danger" [outlined]="true" [attr.data-testid]="'inactivate-' + m.email" (click)="setStatus(m, 'inactivate')">{{ i18n.t('members.inactivate') }}</button>
                } @else {
                  <button pButton type="button" size="small" severity="success" [outlined]="true" [attr.data-testid]="'activate-' + m.email" (click)="setStatus(m, 'activate')">{{ i18n.t('members.activate') }}</button>
                }
              </div>
            </div>
          </div>
        }
        <ng-template #footer>
          <button pButton type="button" severity="secondary" [text]="true" data-testid="edit-cancel" (click)="closeEdit()">{{ i18n.t('members.cancel') }}</button>
          <button pButton type="button" data-testid="edit-save" [loading]="saving()" (click)="save()">{{ i18n.t('members.save') }}</button>
        </ng-template>
      </p-dialog>

      @if (manager()) {
        <p-tabs [(value)]="tab">
          <p-tablist>
            <p-tab value="members" data-testid="tab-members"><i class="pi pi-users" aria-hidden="true"></i> {{ i18n.t('members.tabMembers') }} <span class="count">{{ members().length }}</span></p-tab>
            <p-tab value="pending" data-testid="tab-pending"><i class="pi pi-envelope" aria-hidden="true"></i> {{ i18n.t('invite.pendingTitle') }} <span class="count">{{ pending().length }}</span></p-tab>
          </p-tablist>
          <p-tabpanels>
            <p-tabpanel value="members"><ng-container *ngTemplateOutlet="membersTable" /></p-tabpanel>
            <p-tabpanel value="pending"><ng-container *ngTemplateOutlet="pendingList" /></p-tabpanel>
          </p-tabpanels>
        </p-tabs>
      } @else {
        <ng-container *ngTemplateOutlet="membersTable" />
      }
    </section>

    <ng-template #membersTable>
      <p-table [value]="members()" dataKey="userId" data-testid="members-table" styleClass="members-table" [tableStyle]="{ 'min-width': '64rem' }">
          <ng-template #header>
            <tr>
              <th pSortableColumn="name">{{ i18n.t('members.name') }} <p-sortIcon field="name" /></th>
              <th>{{ i18n.t('members.status') }}</th>
              <th>{{ i18n.t('members.team') }}</th>
              <th>{{ i18n.t('members.hours') }}</th>
              @if (manager()) { <th class="edit-cell"><span class="sr-only">{{ i18n.t('members.manage') }}</span></th> }
            </tr>
          </ng-template>
          <ng-template #body let-m>
              <tr [attr.data-testid]="'member-' + m.email">
                <td>
                  <button type="button" class="person-link" [attr.data-testid]="'view-' + m.email" (click)="viewing.set(m)">
                    <span class="avatar" aria-hidden="true">{{ initialsOf(m.name) }}</span><span class="name-block"><span class="name">{{ m.name }}</span><app-role-badges [admin]="m.roles.admin" [executive]="m.roles.executive" [showEmployee]="false" /></span>
                  </button>
                </td>
                <td><span class="status-dot" [class.inactive]="m.status !== 'ACTIVE'" [attr.data-testid]="'status-' + m.email">{{ i18n.t(m.status === 'ACTIVE' ? 'status.active' : 'status.inactive') }}</span></td>
                <td [attr.data-testid]="'team-' + m.email">{{ teamName(m.teamId) }}</td>
                <td class="num-cell" [attr.data-testid]="'hours-text-' + m.email">{{ m.hoursPerDay }}</td>
                @if (manager()) {
                  <td class="edit-cell">
                    <button pButton type="button" icon="pi pi-pencil" [rounded]="true" [text]="true" severity="secondary"
                      [attr.data-testid]="'edit-' + m.email" [attr.aria-label]="i18n.t('members.edit') + ' ' + m.name" (click)="openEdit(m)"></button>
                  </td>
                }
              </tr>
          </ng-template>
      </p-table>
    </ng-template>

    <ng-template #pendingList>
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
    </ng-template>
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
