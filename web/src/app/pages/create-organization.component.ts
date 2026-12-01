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
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { SkeletonComponent } from './skeleton.component';

/**
 * Create an organisation (REQ-001 BR-12 to BR-14, BR-16 to BR-19, AC-12 to AC-14). Name is required,
 * description optional, a package must be chosen. REQ-001 v5 BR-21: the organisation code is required. There are no payment fields at any step.
 */
@Component({
  selector: 'app-create-organization',
  imports: [ButtonModule, InputTextModule, ReactiveFormsModule, SkeletonComponent, LoadFailedComponent],
  templateUrl: './create-organization.component.html',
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

  protected readonly form = inject(FormBuilder).nonNullable.group({ name: '', code: '', description: '', packageCode: '' });

  /** The list of packages (REQ-014 BR-2). */
  protected readonly view = loadable();

  async ngOnInit(): Promise<void> {
    await this.view.load(
      () => firstValueFrom(this.http.get<{ packages: PackageOption[] }>('/api/packages')),
      (r) => this.packages.set(r.packages),
    );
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
      await this.router.navigate(['/todo']);
    } catch (err) {
      const e = apiError(err);
      this.fieldCodes.set(e.details?.fields ?? {});
      this.errorCode.set(e.code === 'VALIDATION_FAILED' ? null : e.code);
    } finally {
      this.busy.set(false);
    }
  }
}
