import { afterRenderEffect, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { getCountries, getCountryCallingCode, type CountryCode } from 'libphonenumber-js';
import { apiError } from '../core/http';
import { I18nService } from '../core/i18n.service';
import type { MessageKey } from '../core/messages';
import { checkPassword, PASSWORD_CHECKS } from '../core/password-rules';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SessionService } from '../core/session.service';

/** Sign-up (REQ-001 AC-1 to AC-6). The API validates again; its field codes are shown under each field. */
@Component({
  selector: 'app-signup',
  imports: [ButtonModule, InputTextModule, ReactiveFormsModule, RouterLink],
  template: `
    <section class="card narrow">
      <h1>{{ i18n.t('signup.title') }}</h1>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <label>{{ i18n.t('signup.name') }}
          <input pInputText data-testid="signup-name" formControlName="name" autocomplete="name" />
        </label>
        @if (fieldError('name'); as e) { <p class="field-error" data-testid="error-name">{{ e }}</p> }

        <label>{{ i18n.t('signup.email') }}
          <input pInputText data-testid="signup-email" type="email" formControlName="email" autocomplete="email" />
        </label>
        @if (fieldError('email'); as e) { <p class="field-error" data-testid="error-email">{{ e }}</p> }

        <label>{{ i18n.t('signup.password') }}
          <input pInputText data-testid="signup-password" type="password" formControlName="password" autocomplete="new-password" />
        </label>
        <ul class="checklist" data-testid="password-checklist" aria-live="polite">
          @for (check of checks; track check) {
            @let ok = passwordResult().checks[check];
            <li [attr.data-testid]="'rule-' + check" [attr.data-state]="ok ? 'pass' : 'fail'" [class.pass]="ok" [class.fail]="!ok">
              <span aria-hidden="true">{{ ok ? '✓' : '✗' }}</span>
              <span>{{ i18n.t(ruleKey(check)) }}</span>
              <span class="sr-only">({{ i18n.t(ok ? 'password.pass' : 'password.fail') }})</span>
            </li>
          }
        </ul>
        @if (fieldError('password'); as e) { <p class="field-error" data-testid="error-password">{{ e }}</p> }

        <div>
          <span>{{ i18n.t('signup.phone') }}</span>
          <div class="phone">
            <select #countrySelect data-testid="signup-phone-country" formControlName="phoneCountry" [attr.aria-label]="i18n.t('signup.phoneCountry')">
              @for (c of countries(); track c.code) {
                <option [value]="c.code">{{ c.name }} (+{{ c.callingCode }})</option>
              }
            </select>
            <input pInputText data-testid="signup-phone" type="tel" formControlName="phoneNumber" autocomplete="tel-national" [attr.aria-label]="i18n.t('signup.phone')" />
          </div>
        </div>
        @if (fieldError('phoneNumber'); as e) { <p class="field-error" data-testid="error-phoneNumber">{{ e }}</p> }

        <label class="checkbox">
          <input data-testid="signup-policy" type="checkbox" formControlName="acceptedPolicy" />
          {{ i18n.t('signup.policy') }}
        </label>
        <details class="policy">
          <summary>{{ i18n.t('signup.policyRead') }}</summary>
          <p>{{ i18n.t('signup.policySample') }}</p>
        </details>
        @if (fieldError('acceptedPolicy'); as e) { <p class="field-error" data-testid="error-acceptedPolicy">{{ e }}</p> }

        @if (formError()) { <p class="error" data-testid="form-error">{{ formError() }}</p> }
        <button pButton type="submit" data-testid="signup-submit" [disabled]="busy()">{{ i18n.t('signup.submit') }}</button>
      </form>
      <p>{{ i18n.t('signup.haveAccount') }} <a routerLink="/login" data-testid="to-login">{{ i18n.t('signup.toLogin') }}</a></p>
    </section>
  `,
})
export class SignupComponent {
  protected readonly i18n = inject(I18nService);
  private readonly session = inject(SessionService);
  protected readonly checks = PASSWORD_CHECKS;
  protected readonly busy = signal(false);
  private readonly fieldCodes = signal<Record<string, string>>({});
  private readonly errorCode = signal<string | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: '',
    email: '',
    password: '',
    phoneCountry: 'TH' as string,
    phoneNumber: '',
    acceptedPolicy: false,
  });

  private readonly password = toSignal(this.form.controls.password.valueChanges, { initialValue: '' });
  private readonly countrySelect = viewChild<ElementRef<HTMLSelectElement>>('countrySelect');

  constructor() {
    // A language switch re-sorts the countries, and the browser then keeps the selection by position.
    // Put the form's country back on screen after every re-render, so what is shown is what is sent.
    afterRenderEffect(() => {
      this.countries();
      const el = this.countrySelect()?.nativeElement;
      if (el) el.value = this.form.controls.phoneCountry.value;
    });
  }
  /** AC-2: the checklist follows every keystroke. */
  protected readonly passwordResult = computed(() => checkPassword(this.password()));

  /** Countries with their calling codes, named in the current language; Thailand (+66) is the default (BR-3). */
  protected readonly countries = computed(() => {
    const names = new Intl.DisplayNames([this.i18n.locale()], { type: 'region' });
    return (getCountries() as CountryCode[])
      .map((code) => ({ code, callingCode: getCountryCallingCode(code), name: names.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name, this.i18n.locale()));
  });

  protected readonly formError = computed(() => {
    const code = this.errorCode();
    return code ? this.i18n.code('error', code) : '';
  });

  protected ruleKey(check: string): MessageKey {
    return `password.${check}` as MessageKey;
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
      await this.session.signUp(this.form.getRawValue());
      await this.session.routeAfterLogin();
    } catch (err) {
      const e = apiError(err);
      this.fieldCodes.set(e.details?.fields ?? {});
      this.errorCode.set(e.code === 'VALIDATION_FAILED' ? null : e.code);
    } finally {
      this.busy.set(false);
    }
  }
}
