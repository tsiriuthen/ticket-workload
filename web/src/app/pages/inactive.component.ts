import { Component, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { I18nService } from '../core/i18n.service';
import { SessionService } from '../core/session.service';
import { RoleBadgesComponent } from './role-badges.component';
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { SkeletonComponent } from './skeleton.component';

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
  imports: [RouterLink, RoleBadgesComponent, SkeletonComponent, LoadFailedComponent],
  template: `
    <section class="card narrow" data-testid="inactive-notice">
      <h1>{{ i18n.t('inactive.title') }}</h1>
      <p>{{ i18n.t('inactive.body') }} <strong>{{ session.organization()?.organizationName }}</strong></p>
      @if (view.loading()) { <app-skeleton fill="area" [lines]="1" testid="inactive-loading" /> }
      @else if (view.failed()) { <app-load-failed [loader]="view" testid="inactive" /> }
      @else if (own(); as m) {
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

  /** Own membership (REQ-014 BR-2). */
  protected readonly view = loadable();

  async ngOnInit(): Promise<void> {
    await this.view.load(
      () => firstValueFrom(this.http.get<OwnMembership>('/api/me/membership')),
      (m) => this.own.set(m),
    );
  }
}
