import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { apiError } from '../core/http';
import { I18nService } from '../core/i18n.service';
import { SessionService } from '../core/session.service';
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { SkeletonComponent } from './skeleton.component';

/** Organisation settings for admins: change the organisation code (REQ-001 v5 BR-21, REQ-004 BR-8a). */
@Component({
  selector: 'app-organization-settings',
  imports: [FormsModule, ButtonModule, InputTextModule, SkeletonComponent, LoadFailedComponent],
  template: `
    <section class="card narrow">
      <h1>{{ i18n.t('settings.title') }}</h1>
      @if (view.loading()) { <app-skeleton fill="area" [lines]="3" testid="settings-loading" /> }
      @else if (view.failed()) { <app-load-failed [loader]="view" testid="settings" /> }
      @else {
      <form (ngSubmit)="save()" novalidate>
        <label><span class="label-text">{{ i18n.t('settings.code') }}<span class="required-mark" aria-hidden="true">*</span></span>
          <input pInputText class="org-code-input" name="code" data-testid="settings-code" [placeholder]="i18n.t('ph.orgCode')" [(ngModel)]="code" maxlength="5" />
        </label>
        <p class="hint">{{ i18n.t('settings.codeNote') }}</p>
        @if (error()) { <p class="error" data-testid="settings-error">{{ error() }}</p> }
        @if (saved()) { <p class="notice" data-testid="settings-saved">{{ i18n.t('settings.saved') }}</p> }
        <button pButton type="submit" data-testid="settings-save">{{ i18n.t('settings.save') }}</button>
      </form>
      }
    </section>
  `,
})
export class OrganizationSettingsComponent implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);
  protected code = '';
  protected readonly saved = signal(false);
  private readonly problem = signal<{ kind: 'error' | 'field'; code: string } | null>(null);
  protected readonly error = computed(() => {
    const p = this.problem();
    return p ? this.i18n.code(p.kind, p.code) : '';
  });

  /** The current code (REQ-014 BR-2). */
  protected readonly view = loadable();

  async ngOnInit(): Promise<void> {
    const id = this.session.organization()?.organizationId;
    await this.view.load(
      () => firstValueFrom(this.http.get<{ code: string }>(`/api/organizations/${id}`)),
      (org) => (this.code = org.code),
    );
  }

  protected async save(): Promise<void> {
    this.saved.set(false);
    this.problem.set(null);
    try {
      const r = await firstValueFrom(this.http.patch<{ code: string }>('/api/organization/code', { code: this.code }));
      this.code = r.code;
      this.saved.set(true);
    } catch (err) {
      const e = apiError(err);
      const field = e.details?.fields?.['code'];
      this.problem.set(field ? { kind: 'field', code: field } : { kind: 'error', code: e.code });
    }
  }
}
