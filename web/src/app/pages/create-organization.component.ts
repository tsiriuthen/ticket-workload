import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { apiError } from '../core/http';
import { I18nService } from '../core/i18n.service';
import { SessionService, type Membership } from '../core/session.service';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import type { PackageOption } from './packages';

/**
 * Create an organisation (REQ-001 BR-12 to BR-14, BR-16 to BR-19, AC-12 to AC-14). Name is required,
 * description optional, a package must be chosen. There are no payment fields at any step.
 */
@Component({
  selector: 'app-create-organization',
  imports: [ButtonModule, InputTextModule, ReactiveFormsModule],
  template: `
    <section class="card narrow">
      <h1>{{ i18n.t('create.title') }}</h1>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <label>{{ i18n.t('create.name') }} <input pInputText data-testid="org-name" formControlName="name" /></label>
        @if (fieldError('name'); as e) { <p class="field-error" data-testid="error-name">{{ e }}</p> }

        <label>{{ i18n.t('create.description') }} <textarea data-testid="org-description" formControlName="description" rows="3"></textarea></label>

        <fieldset class="packages">
          <legend>{{ i18n.t('create.package') }}</legend>
          @for (p of packages(); track p.code) {
            <label>
              <input type="radio" formControlName="packageCode" [value]="p.code" [attr.data-testid]="'package-' + p.code" />
              <span>{{ p.name }}</span>
              @if (p.isSample) { <span class="badge">{{ i18n.t('package.sample') }}</span> }
            </label>
          }
        </fieldset>
        @if (fieldError('packageCode'); as e) { <p class="field-error" data-testid="error-packageCode">{{ e }}</p> }

        <p class="muted">{{ i18n.t('create.trialNote') }}</p>
        <p class="muted">{{ i18n.t('create.noPayment') }}</p>
        @if (formError()) { <p class="error" data-testid="form-error">{{ formError() }}</p> }
        <button pButton type="submit" data-testid="org-submit" [disabled]="busy()">{{ i18n.t('create.submit') }}</button>
      </form>
    </section>
  `,
})
export class CreateOrganizationComponent implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  protected readonly packages = signal<PackageOption[]>([]);
  protected readonly busy = signal(false);
  private readonly fieldCodes = signal<Record<string, string>>({});
  private readonly errorCode = signal<string | null>(null);
  protected readonly formError = computed(() => (this.errorCode() ? this.i18n.code('error', this.errorCode()!) : ''));

  protected readonly form = inject(FormBuilder).nonNullable.group({ name: '', description: '', packageCode: '' });

  async ngOnInit(): Promise<void> {
    const r = await firstValueFrom(this.http.get<{ packages: PackageOption[] }>('/api/packages'));
    this.packages.set(r.packages);
  }

  protected fieldError(field: string): string {
    const code = this.fieldCodes()[field];
    return code ? this.i18n.code('field', code) : '';
  }

  protected async submit(): Promise<void> {
    this.busy.set(true);
    this.fieldCodes.set({});
    this.errorCode.set(null);
    try {
      const r = await firstValueFrom(
        this.http.post<{ token: string; organization: { id: string; name: string } }>('/api/organizations', this.form.getRawValue()),
      );
      const membership: Membership = {
        organizationId: r.organization.id,
        organizationName: r.organization.name,
        roles: { admin: true, executive: false },
        status: 'ACTIVE',
      };
      this.session.useOrganizationToken(r.token, membership);
      await this.session.loadMemberships();
      await this.router.navigate(['/status']);
    } catch (err) {
      const e = apiError(err);
      this.fieldCodes.set(e.details?.fields ?? {});
      this.errorCode.set(e.code === 'VALIDATION_FAILED' ? null : e.code);
    } finally {
      this.busy.set(false);
    }
  }
}
