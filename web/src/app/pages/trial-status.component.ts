import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { apiError } from '../core/http';
import { I18nService } from '../core/i18n.service';
import { SessionService } from '../core/session.service';
import { browserTimeZone, formatDate, trialDaysLeft } from '../core/trial';
import { ButtonModule } from 'primeng/button';
import type { PackageOption, SubscriptionView } from './packages';

/**
 * Trial status and package (REQ-001 AC-16, AC-17). Days are counted in the display time zone, the
 * browser's in this change (SA decision S1, design.md).
 */
@Component({
  selector: 'app-trial-status',
  imports: [ButtonModule, FormsModule],
  template: `
    <section class="card narrow">
      <h1>{{ i18n.t('status.title') }} · {{ session.organization()?.organizationName }}</h1>
      @if (sub(); as s) {
        @if (s.trialEndsAt) {
          <p>{{ i18n.t('status.trialLeft') }}</p>
          <p><span class="big-number" data-testid="trial-days-left">{{ daysLeft() }}</span> {{ i18n.t('status.days') }}</p>
          <p>{{ i18n.t('status.trialEnds') }}: <span data-testid="trial-ends">{{ date(s.trialEndsAt) }}</span></p>
          <p>{{ i18n.t('status.nextPackage') }}: <strong data-testid="next-package">{{ s.packageName }}</strong>
            @if (s.packageIsSample) { <span class="badge">{{ i18n.t('package.sample') }}</span> }
          </p>
        } @else {
          <p data-testid="no-trial">{{ i18n.t('status.noTrial') }}</p>
          <p>{{ i18n.t('status.currentPackage') }}: <strong data-testid="current-package">{{ s.packageName }}</strong>
            @if (s.packageIsSample) { <span class="badge">{{ i18n.t('package.sample') }}</span> }
          </p>
          <p>{{ i18n.t('status.effectiveFrom') }}: {{ date(s.packageEffectiveAt) }}</p>
        }

        @if (s.inTrial && session.organization()?.roles?.admin) {
          <form class="packages" (ngSubmit)="change()">
            <label>{{ i18n.t('status.change') }}
              <select data-testid="change-package" name="packageCode" [(ngModel)]="chosen">
                @for (p of packages(); track p.code) {
                  <option [value]="p.code">{{ p.name }}{{ p.isSample ? ' (' + i18n.t('package.sample') + ')' : '' }}</option>
                }
              </select>
            </label>
            <button pButton type="submit" data-testid="change-package-submit" [disabled]="chosen === s.packageCode">{{ i18n.t('status.changeConfirm') }}</button>
          </form>
        }
        @if (notice()) { <p class="muted" data-testid="change-notice">{{ notice() }}</p> }
        @if (error()) { <p class="error">{{ error() }}</p> }
        <p class="muted">{{ i18n.t('status.timeZone') }}: {{ timeZone }}</p>
      }
    </section>
  `,
})
export class TrialStatusComponent implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly session = inject(SessionService);
  private readonly http = inject(HttpClient);
  protected readonly timeZone = browserTimeZone();
  protected readonly sub = signal<SubscriptionView | null>(null);
  protected readonly packages = signal<PackageOption[]>([]);
  protected readonly notice = signal('');
  protected readonly error = signal('');
  protected chosen = '';

  protected readonly daysLeft = computed(() => {
    const s = this.sub();
    return s?.trialEndsAt ? trialDaysLeft(s.trialEndsAt, new Date(), this.timeZone) : 0;
  });

  async ngOnInit(): Promise<void> {
    const [sub, pk] = await Promise.all([
      firstValueFrom(this.http.get<SubscriptionView>('/api/subscription')),
      firstValueFrom(this.http.get<{ packages: PackageOption[] }>('/api/packages')),
    ]);
    this.sub.set(sub);
    this.packages.set(pk.packages);
    this.chosen = sub.packageCode;
  }

  protected date(instant: string): string {
    return formatDate(instant, this.i18n.locale(), this.timeZone);
  }

  protected async change(): Promise<void> {
    this.notice.set('');
    this.error.set('');
    try {
      const updated = await firstValueFrom(this.http.put<SubscriptionView>('/api/subscription/package', { packageCode: this.chosen }));
      this.sub.set(updated);
      this.notice.set(this.i18n.t('status.changed'));
    } catch (err) {
      this.error.set(this.i18n.code('error', apiError(err).code));
    }
  }
}
