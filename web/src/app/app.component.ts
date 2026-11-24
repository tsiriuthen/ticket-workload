import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PopoverModule } from 'primeng/popover';
import { SelectModule } from 'primeng/select';
import { initials } from './core/initials';
import { I18nService } from './core/i18n.service';
import { SessionService } from './core/session.service';
import { NotificationBellComponent } from './pages/notification-bell.component';

/** Language choices, each shown with its flag and its own name. */
const LANGUAGES = [
  { value: 'th' as const, label: 'ไทย', flag: 'th' },
  { value: 'en' as const, label: 'English', flag: 'gb' },
];


@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule, PopoverModule, SelectModule, NotificationBellComponent],
  templateUrl: './app.component.html',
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
