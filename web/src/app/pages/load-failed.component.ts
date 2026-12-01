import { Component, inject, input } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { I18nService } from '../core/i18n.service';
import type { Loadable } from '../core/loadable';

/**
 * Shown in place of a part's body when its data could not load (REQ-014 BR-11, design T4):
 * "โหลดข้อมูลไม่สำเร็จ" / "Could not load the data" and "ลองใหม่" / "Try again", which loads again with the
 * skeleton first. Test ids: `<testid>-load-failed`, `<testid>-retry`.
 */
@Component({
  selector: 'app-load-failed',
  imports: [ButtonModule],
  template: `
    <div class="load-failed" role="alert" [attr.data-testid]="testid() + '-load-failed'">
      <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
      <span>{{ i18n.t('loading.failed') }}</span>
      <button pButton type="button" size="small" [outlined]="true" icon="pi pi-refresh" [attr.data-testid]="testid() + '-retry'" (click)="loader().retry()">
        {{ i18n.t('loading.retry') }}
      </button>
    </div>
  `,
})
export class LoadFailedComponent {
  protected readonly i18n = inject(I18nService);
  readonly loader = input.required<Loadable>();
  readonly testid = input.required<string>();
}
