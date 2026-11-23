import { Component, effect, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { I18nService } from './core/i18n.service';
import { SessionService } from './core/session.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="topbar">
      <a class="brand" routerLink="/">{{ i18n.t('app.name') }}</a>
      @if (session.organization()?.status === 'ACTIVE') {
        <nav>
          <a routerLink="/status" routerLinkActive="active" data-testid="nav-status">{{ i18n.t('nav.status') }}</a>
          <a routerLink="/members" routerLinkActive="active" data-testid="nav-members">{{ i18n.t('nav.members') }}</a>
          <a routerLink="/org-chart" routerLinkActive="active" data-testid="nav-chart">{{ i18n.t('nav.chart') }}</a>
        </nav>
      }
      <div class="spacer"></div>
      @if (session.organization(); as org) {
        <label class="tenant">
          <span>{{ i18n.t('nav.organization') }}</span>
          <select data-testid="org-switcher" [value]="org.organizationId" (change)="switchTo($any($event.target).value)">
            @for (m of session.memberships(); track m.organizationId) {
              <option [value]="m.organizationId" [selected]="m.organizationId === org.organizationId">{{ m.organizationName }}</option>
            }
          </select>
        </label>
      }
      <span class="lang" role="group" aria-label="Language">
        <button type="button" class="link" data-testid="lang-th" [attr.aria-pressed]="i18n.lang() === 'th'" (click)="i18n.setLang('th')">{{ i18n.t('lang.th') }}</button>
        <button type="button" class="link" data-testid="lang-en" [attr.aria-pressed]="i18n.lang() === 'en'" (click)="i18n.setLang('en')">{{ i18n.t('lang.en') }}</button>
      </span>
      @if (session.isLoggedIn()) {
        <span class="muted">{{ session.session()?.email }}</span>
        <button type="button" class="link" data-testid="logout" (click)="session.logOut()">{{ i18n.t('nav.logout') }}</button>
      }
    </header>
    <main>
      <router-outlet />
    </main>
  `,
})
export class AppComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly session = inject(SessionService);

  constructor() {
    // Keep the organisation switcher filled whenever an organisation is chosen.
    effect(() => {
      if (this.session.organization() && this.session.memberships().length === 0) {
        void this.session.loadMemberships();
      }
    });
  }

  protected async switchTo(organizationId: string): Promise<void> {
    if (organizationId === this.session.organization()?.organizationId) return;
    await this.session.choose(organizationId);
    const chosen = this.session.organization();
    // Full reload so no data of the previous organisation stays in memory.
    window.location.assign(chosen ? this.session.homeFor(chosen) : '/organizations/choose');
  }
}
