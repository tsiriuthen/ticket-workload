import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../core/i18n.service';

/** A user with no organisation can create one or wait for an invitation (REQ-001 BR-11, AC-11). */
@Component({
  selector: 'app-no-organization',
  imports: [RouterLink],
  template: `
    <section class="card narrow" data-testid="no-organization">
      <h1>{{ i18n.t('none.title') }}</h1>
      <p><a class="button" routerLink="/organizations/new" data-testid="create-org">{{ i18n.t('none.create') }}</a></p>
      <p class="muted" data-testid="wait-for-invite">{{ i18n.t('none.wait') }}</p>
    </section>
  `,
})
export class NoOrganizationComponent {
  protected readonly i18n = inject(I18nService);
}
