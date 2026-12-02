import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { apiError } from '../core/http';
import { I18nService } from '../core/i18n.service';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SessionService } from '../core/session.service';

/**
 * Login (REQ-001 AC-7 to AC-9). Every failure, including a locked account, shows the one message the
 * client gave (BR-7); see design.md I4 for the open question about a locked-account message.
 */
@Component({
  selector: 'app-login',
  imports: [ButtonModule, InputTextModule, ReactiveFormsModule, RouterLink],
  template: `
    <section class="card narrow">
      <h1>{{ i18n.t('login.title') }}</h1>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <label><span class="label-text">{{ i18n.t('signup.email') }}<span class="required-mark" aria-hidden="true">*</span></span> <input pInputText data-testid="login-email" [placeholder]="i18n.t('ph.email')" type="email" formControlName="email" autocomplete="username" /></label>
        <label><span class="label-text">{{ i18n.t('signup.password') }}<span class="required-mark" aria-hidden="true">*</span></span> <input pInputText data-testid="login-password" type="password" formControlName="password" autocomplete="current-password" /></label>
        @if (error()) { <p class="error" data-testid="login-error">{{ error() }}</p> }
        <button pButton type="submit" data-testid="login-submit" [disabled]="busy()">{{ i18n.t('login.submit') }}</button>
      </form>
      <p>{{ i18n.t('login.noAccount') }} <a routerLink="/signup" data-testid="to-signup">{{ i18n.t('login.toSignup') }}</a></p>
    </section>
  `,
})
export class LoginComponent {
  protected readonly i18n = inject(I18nService);
  private readonly session = inject(SessionService);
  protected readonly busy = signal(false);
  private readonly errorCode = signal<string | null>(null);
  protected readonly error = computed(() => (this.errorCode() ? this.i18n.code('error', this.errorCode()!) : ''));

  protected readonly form = inject(FormBuilder).nonNullable.group({ email: '', password: '' });

  protected async submit(): Promise<void> {
    this.busy.set(true);
    this.errorCode.set(null);
    try {
      const { email, password } = this.form.getRawValue();
      await this.session.logIn(email, password);
      await this.session.routeAfterLogin();
    } catch (err) {
      this.errorCode.set(apiError(err).code);
    } finally {
      this.busy.set(false);
    }
  }
}
