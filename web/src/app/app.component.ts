import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PopoverModule } from 'primeng/popover';
import { SelectModule } from 'primeng/select';
import { initials } from './core/initials';
import { I18nService } from './core/i18n.service';
import { SessionService } from './core/session.service';

/** Language choices, each shown with its flag and its own name. */
const LANGUAGES = [
  { value: 'th' as const, label: 'ไทย', flag: 'th' },
  { value: 'en' as const, label: 'English', flag: 'gb' },
];


@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule, PopoverModule, SelectModule],
  template: `
    <div class="shell" [class.with-sidebar]="session.organization()?.status === 'ACTIVE'">
    @if (session.organization()?.status === 'ACTIVE') {
      <aside class="sidebar" [class.collapsed]="collapsed()">
        <div class="sidebar-head">
          <a class="brand" routerLink="/"><span class="label">{{ i18n.t('app.name') }}</span></a>
        <button type="button" class="sidebar-toggle" data-testid="sidebar-toggle" (click)="toggleSidebar()"
          [attr.aria-expanded]="!collapsed()" [attr.aria-label]="i18n.t(collapsed() ? 'nav.expand' : 'nav.collapse')">
          <i class="pi" [class.pi-angle-double-left]="!collapsed()" [class.pi-bars]="collapsed()" aria-hidden="true"></i>
        </button>
        </div>
        <nav>
          <a routerLink="/status" routerLinkActive="active" data-testid="nav-status" (click)="collapsed.set(true)" [attr.title]="collapsed() ? i18n.t('nav.status') : null">
            <i class="pi pi-chart-line" aria-hidden="true"></i><span class="label">{{ i18n.t('nav.status') }}</span>
          </a>
          <a routerLink="/members" routerLinkActive="active" data-testid="nav-members" (click)="collapsed.set(true)" [attr.title]="collapsed() ? i18n.t('nav.members') : null">
            <i class="pi pi-users" aria-hidden="true"></i><span class="label">{{ i18n.t('nav.members') }}</span>
          </a>
          <a routerLink="/org-chart" routerLinkActive="active" data-testid="nav-chart" (click)="collapsed.set(true)" [attr.title]="collapsed() ? i18n.t('nav.chart') : null">
            <i class="pi pi-sitemap" aria-hidden="true"></i><span class="label">{{ i18n.t('nav.chart') }}</span>
          </a>
        </nav>
      </aside>
    }
    @if (!collapsed() && session.organization()?.status === 'ACTIVE') { <div class="sidebar-backdrop" data-testid="sidebar-backdrop" (click)="collapsed.set(true)"></div> }
    <div class="shell-main">
    <header class="topbar">
      @if (session.organization()?.status !== 'ACTIVE') { <a class="brand" routerLink="/">{{ i18n.t('app.name') }}</a> }
      <div class="spacer"></div>
      @if (session.organization(); as org) {
        <p-select class="org-select" data-testid="org-switcher" [ariaLabel]="i18n.t('nav.organization')" [options]="session.memberships()"
          optionLabel="organizationName" optionValue="organizationId" [ngModel]="org.organizationId" (onChange)="switchTo($event.value)" appendTo="body">
          <ng-template #selectedItem let-o>
            @if (o) { <span class="org-option"><i class="pi pi-building" aria-hidden="true"></i>{{ o.organizationName }}</span> }
          </ng-template>
          <ng-template #item let-o>
            <span class="org-option"><i class="pi pi-building" aria-hidden="true"></i>{{ o.organizationName }}</span>
          </ng-template>
        </p-select>
      }
      <p-select class="lang-select" data-testid="lang-select" ariaLabel="Language" [options]="languages" optionLabel="label" optionValue="value"
        [ngModel]="i18n.lang()" (onChange)="i18n.setLang($event.value)" appendTo="body">
        <ng-template #selectedItem let-o>
          @if (o) { <span class="lang-option"><span class="flag" [class]="'flag flag-' + o.flag" aria-hidden="true"></span>{{ o.label }}</span> }
        </ng-template>
        <ng-template #item let-o>
          <span class="lang-option"><span [class]="'flag flag-' + o.flag" aria-hidden="true"></span>{{ o.label }}</span>
        </ng-template>
      </p-select>
      @if (session.isLoggedIn()) {
        <button type="button" class="profile-button" data-testid="profile-menu" [attr.aria-label]="session.session()?.name" (click)="profile.toggle($event)">
          <span class="avatar">{{ initialsOf(session.session()?.name ?? '') }}</span>
          <i class="pi pi-angle-down" aria-hidden="true"></i>
        </button>
        <p-popover #profile styleClass="profile-popover" appendTo="body">
          <div class="profile-card">
            <span class="avatar avatar--lg">{{ initialsOf(session.session()?.name ?? '') }}</span>
            <div>
              <div class="profile-name" data-testid="profile-name">{{ session.session()?.name }}</div>
              <div class="profile-email">{{ session.session()?.email }}</div>
              @if (session.organization(); as org) { <div class="profile-org">{{ org.organizationName }}</div> }
            </div>
          </div>
          <ul class="profile-menu">
            <li><button type="button" disabled data-testid="profile-settings"><i class="pi pi-cog" aria-hidden="true"></i>{{ i18n.t('nav.profileSettings') }}<span class="soon">{{ i18n.t('nav.soon') }}</span></button></li>
            <li><button type="button" class="danger-text" data-testid="logout" (click)="profile.hide(); session.logOut()"><i class="pi pi-sign-out" aria-hidden="true"></i>{{ i18n.t('nav.logout') }}</button></li>
          </ul>
        </p-popover>
      }
    </header>
    <main>
      <router-outlet />
    </main>
    </div>
    </div>
  `,
})
export class AppComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly session = inject(SessionService);
  protected readonly languages = LANGUAGES;
  protected initialsOf(name: string): string {
    return initials(name);
  }
  /** Sidebar folded to icons only; remembered per browser. */
  protected readonly collapsed = signal(true);

  protected toggleSidebar(): void {
    this.collapsed.update((c) => !c);
  }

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
