import { Component, inject, type OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { apiError } from '../core/http';
import { I18nService } from '../core/i18n.service';
import type { MessageKey } from '../core/messages';
import { SessionService } from '../core/session.service';

/** Choose an organisation before any work page (REQ-001 BR-10, AC-10). */
@Component({
  selector: 'app-choose-organization',
  imports: [RouterLink],
  template: `
    <section class="card narrow">
      <h1>{{ i18n.t('choose.title') }}</h1>
      <p class="muted">{{ i18n.t('choose.hint') }}</p>
      <ul class="org-list" data-testid="org-list">
        @for (m of session.memberships(); track m.organizationId) {
          <li>
            <button type="button" class="secondary" [attr.data-testid]="'choose-' + m.organizationName" (click)="choose(m.organizationId)">
              {{ m.organizationName }} · {{ i18n.t(roleKey(m.role)) }}
            </button>
          </li>
        }
      </ul>
      @if (error()) { <p class="error">{{ error() }}</p> }
      <p><a routerLink="/organizations/new" data-testid="to-create-org">{{ i18n.t('choose.create') }}</a></p>
    </section>
  `,
})
export class ChooseOrganizationComponent implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly session = inject(SessionService);
  private readonly router = inject(Router);
  protected readonly error = signal('');

  async ngOnInit(): Promise<void> {
    const list = await this.session.loadMemberships();
    if (list.length === 0) await this.router.navigate(['/welcome']);
  }

  protected roleKey(role: string): MessageKey {
    return `role.${role}` as MessageKey;
  }

  protected async choose(organizationId: string): Promise<void> {
    try {
      await this.session.choose(organizationId);
      await this.router.navigate(['/status']);
    } catch (err) {
      this.error.set(this.i18n.code('error', apiError(err).code));
    }
  }
}
