import { Component, inject, input } from '@angular/core';
import { I18nService } from '../core/i18n.service';

/** Employee always, plus admin and executive when held (REQ-002 BR-1, BR-3). */
@Component({
  selector: 'app-role-badges',
  template: `
    <span class="roles" data-testid="roles">
      @if (showEmployee()) { <span class="role role--employee">{{ i18n.t('role.employee') }}</span> }
      @if (admin()) { <span class="role role--admin" data-testid="role-admin">{{ i18n.t('role.admin') }}</span> }
      @if (executive()) { <span class="role role--executive" data-testid="role-executive">{{ i18n.t('role.executive') }}</span> }
      @if (inactive()) { <span class="badge" data-testid="status-inactive">{{ i18n.t('status.inactive') }}</span> }
    </span>
  `,
})
export class RoleBadgesComponent {
  protected readonly i18n = inject(I18nService);
  readonly admin = input(false);
  readonly executive = input(false);
  readonly inactive = input(false);
  /** Everyone is an employee; lists may hide that badge and show only the extra roles. */
  readonly showEmployee = input(true);
}
