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
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { SkeletonComponent } from './skeleton.component';

/**
 * Trial status and package (REQ-001 AC-16, AC-17). Days are counted in the display time zone, the
 * browser's in this change (SA decision S1, design.md).
 */
@Component({
  selector: 'app-trial-status',
  imports: [ButtonModule, FormsModule, SkeletonComponent, LoadFailedComponent],
  templateUrl: './trial-status.component.html',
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

  /** Subscription and packages load as one part (REQ-014 BR-2). */
  protected readonly view = loadable();

  async ngOnInit(): Promise<void> {
    await this.view.load(
      () =>
        Promise.all([
          firstValueFrom(this.http.get<SubscriptionView>('/api/subscription')),
          firstValueFrom(this.http.get<{ packages: PackageOption[] }>('/api/packages')),
        ]),
      ([sub, pk]) => {
        this.sub.set(sub);
        this.packages.set(pk.packages);
        this.chosen = sub.packageCode;
      },
    );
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
