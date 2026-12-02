import { Component, inject, type OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { I18nService } from '../core/i18n.service';
import { SessionService } from '../core/session.service';
import { InvitationsListComponent } from './invitations-list.component';
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { SkeletonComponent } from './skeleton.component';

/**
 * A user with no organisation can create one or wait for an invitation (REQ-001 BR-11, AC-11), and sees
 * their pending invitations with accept and decline (REQ-002 BR-9, AC-2).
 */
@Component({
  selector: 'app-no-organization',
  imports: [RouterLink, InvitationsListComponent, SkeletonComponent, LoadFailedComponent],
  template: `
    <section class="card narrow" data-testid="no-organization">
      <h1>{{ i18n.t('none.title') }}</h1>
      @if (view.loading()) { <app-skeleton fill="area" [lines]="2" testid="none-invitations-loading" /> }
      @else if (view.failed()) { <app-load-failed [loader]="view" testid="none-invitations" /> }
      @else { <app-invitations-list (accepted)="afterAccept()" /> }
      <p><a class="button" routerLink="/organizations/new" data-testid="create-org">{{ i18n.t('none.create') }}</a></p>
      <p class="muted" data-testid="wait-for-invite">{{ i18n.t('none.wait') }}</p>
    </section>
  `,
})
export class NoOrganizationComponent implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  /** Invitations to this account (REQ-014 S3). */
  protected readonly view = loadable();

  async ngOnInit(): Promise<void> {
    await this.view.load(() => this.session.loadInvitations(), () => undefined);
  }

  /** After accepting, the user belongs to an organisation and can choose it. */
  protected async afterAccept(): Promise<void> {
    await this.router.navigate(['/organizations/choose']);
  }
}
