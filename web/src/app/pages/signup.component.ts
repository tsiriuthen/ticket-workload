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
  templateUrl: './signup.component.html',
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
