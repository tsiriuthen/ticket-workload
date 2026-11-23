import { Component, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { I18nService } from '../core/i18n.service';
import { SessionService } from '../core/session.service';
import { RoleBadgesComponent } from './role-badges.component';

interface OwnMembership {
  roles: { employee: true; admin: boolean; executive: boolean };
  status: 'ACTIVE' | 'INACTIVE';
}

/**
 * What an inactive member sees after choosing the organisation (REQ-002 BR-17, SA decision S1): a notice
 * and their own membership, nothing else. Viewing their own past work comes with REQ-005/006.
 */
@Component({
  selector: 'app-inactive',
  imports: [RouterLink, RoleBadgesComponent],
  template: `
    <section class="card narrow" data-testid="inactive-notice">
      <h1>{{ i18n.t('inactive.title') }}</h1>
      <p>{{ i18n.t('inactive.body') }} <strong>{{ session.organization()?.organizationName }}</strong></p>
      @if (own(); as m) {
        <p>{{ i18n.t('members.roles') }}: <app-role-badges [admin]="m.roles.admin" [executive]="m.roles.executive" [inactive]="m.status === 'INACTIVE'" /></p>
      }
      <p class="muted">{{ i18n.t('inactive.hint') }}</p>
      <p><a routerLink="/organizations/choose" data-testid="to-choose">{{ i18n.t('inactive.chooseOther') }}</a></p>
    </section>
  `,
})
export class InactiveComponent implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly session = inject(SessionService);
  private readonly http = inject(HttpClient);
  protected readonly own = signal<OwnMembership | null>(null);

  async ngOnInit(): Promise<void> {
    this.own.set(await firstValueFrom(this.http.get<OwnMembership>('/api/me/membership')));
  }
}
