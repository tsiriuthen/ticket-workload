import { Component, inject, output, signal } from '@angular/core';
import { apiError } from '../core/http';
import { I18nService } from '../core/i18n.service';
import { SessionService } from '../core/session.service';
import { formatDate } from '../core/trial';
import { browserTimeZone } from '../core/trial';
import { ButtonModule } from 'primeng/button';
import { RoleBadgesComponent } from './role-badges.component';

/** Invitations sent to the user's email, with accept and decline (REQ-002 BR-9, AC-2 to AC-4). */
@Component({
  selector: 'app-invitations-list',
  imports: [ButtonModule, RoleBadgesComponent],
  template: `
    @if (session.invitations().length > 0) {
      <section data-testid="my-invitations">
        <h2>{{ i18n.t('invite.mineTitle') }}</h2>
        <ul class="org-list">
          @for (inv of session.invitations(); track inv.id) {
            <li class="invitation" [attr.data-testid]="'invitation-' + inv.organizationName">
              <div>
                <strong>{{ inv.organizationName }}</strong>
                <app-role-badges [admin]="inv.roles.admin" [executive]="inv.roles.executive" />
                <div class="muted">{{ i18n.t('invite.expires') }}: {{ date(inv.expiresAt) }}</div>
              </div>
              <div class="actions">
                <button pButton type="button" data-testid="invitation-accept" (click)="accept(inv.id)">{{ i18n.t('invite.accept') }}</button>
                <button pButton type="button" severity="secondary" [outlined]="true" data-testid="invitation-decline" (click)="decline(inv.id)">{{ i18n.t('invite.decline') }}</button>
              </div>
            </li>
          }
        </ul>
        @if (error()) { <p class="error" data-testid="invitation-error">{{ error() }}</p> }
      </section>
    }
  `,
})
export class InvitationsListComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly session = inject(SessionService);
  protected readonly error = signal('');
  /** Fires after an invitation is accepted, so the page can refresh what it shows. */
  readonly accepted = output<void>();
  private readonly timeZone = browserTimeZone();

  protected date(instant: string): string {
    return formatDate(instant, this.i18n.locale(), this.timeZone);
  }

  protected async accept(id: string): Promise<void> {
    this.error.set('');
    try {
      await this.session.acceptInvitation(id);
      this.accepted.emit();
    } catch (err) {
      this.error.set(this.i18n.code('error', apiError(err).code));
      await this.session.loadInvitations();
    }
  }

  protected async decline(id: string): Promise<void> {
    this.error.set('');
    try {
      await this.session.declineInvitation(id);
    } catch (err) {
      this.error.set(this.i18n.code('error', apiError(err).code));
      await this.session.loadInvitations();
    }
  }
}
