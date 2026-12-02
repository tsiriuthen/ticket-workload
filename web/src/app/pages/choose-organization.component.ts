import { Component, inject, type OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { apiError } from '../core/http';
import { I18nService } from '../core/i18n.service';
import { SessionService } from '../core/session.service';
import { InvitationsListComponent } from './invitations-list.component';
import { ButtonModule } from 'primeng/button';
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { SkeletonComponent } from './skeleton.component';
import { RoleBadgesComponent } from './role-badges.component';

/**
 * Choose an organisation before any work page (REQ-001 BR-10, AC-10). Also lists the user's invitations
 * (REQ-002 AC-3) and marks organisations where the user is inactive.
 */
@Component({
  selector: 'app-choose-organization',
  imports: [ButtonModule, RouterLink, InvitationsListComponent, RoleBadgesComponent, SkeletonComponent, LoadFailedComponent],
  template: `
    <section class="card narrow">
      <h1>{{ i18n.t('choose.title') }}</h1>
      <p class="muted">{{ i18n.t('choose.hint') }}</p>
      @if (view.loading()) { <app-skeleton testid="choose-loading" /> }
      @else if (view.failed()) { <app-load-failed [loader]="view" testid="choose" /> }
      @else {
      <ul class="org-list" data-testid="org-list">
        @for (m of session.memberships(); track m.organizationId) {
          <li>
            <button pButton type="button" severity="secondary" [outlined]="true" [attr.data-testid]="'choose-' + m.organizationName" (click)="choose(m.organizationId)">
              <span>{{ m.organizationName }}</span>
              <app-role-badges [admin]="m.roles.admin" [executive]="m.roles.executive" [inactive]="m.status === 'INACTIVE'" />
            </button>
          </li>
        }
      </ul>
      @if (error()) { <p class="error">{{ error() }}</p> }
      <app-invitations-list />
      }
      <p><a routerLink="/organizations/new" data-testid="to-create-org">{{ i18n.t('choose.create') }}</a></p>
    </section>
  `,
})
export class ChooseOrganizationComponent implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly session = inject(SessionService);
  private readonly router = inject(Router);
  protected readonly error = signal('');
  /** Organisations and invitations load as one part (REQ-014 BR-2). */
  protected readonly view = loadable();

  async ngOnInit(): Promise<void> {
    await this.view.load(
      () => Promise.all([this.session.loadMemberships(), this.session.loadInvitations()]),
      ([list]) => {
        if (list.length === 0) void this.router.navigate(['/welcome']);
      },
    );
  }

  protected async choose(organizationId: string): Promise<void> {
    try {
      await this.session.choose(organizationId);
      const chosen = this.session.organization();
      await this.router.navigate([chosen ? this.session.homeFor(chosen) : '/organizations/choose']);
    } catch (err) {
      this.error.set(this.i18n.code('error', apiError(err).code));
    }
  }
}
