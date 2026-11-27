import { Component, effect, inject, input, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { I18nService } from '../core/i18n.service';
import type { PersonWorkload } from './workload.model';

/**
 * REQ-007 BR-7, BR-8: a warning, never a block, for every chosen person who is overloaded or nearly overloaded.
 * Used wherever assignees are chosen: New task, Add assignees, Change assignee and Transfer (design T4).
 */
@Component({
  selector: 'app-overload-warning',
  template: `
    @if (flagged().length) {
      <div class="warning-box overload-warning" data-testid="overload-warning" role="status">
        <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
        <ul>
          @for (p of flagged(); track p.userId) {
            <li [attr.data-testid]="'overload-' + p.userId">{{ line(p) }}</li>
          }
        </ul>
      </div>
    }
  `,
})
export class OverloadWarningComponent {
  /** The chosen people; a single id or a list. */
  readonly userIds = input<string[] | string | null>(null);
  /** Names for the warning lines, by user id. */
  readonly names = input<Record<string, string>>({});
  protected readonly i18n = inject(I18nService);
  private readonly http = inject(HttpClient);
  protected readonly flagged = signal<PersonWorkload[]>([]);
  private asked = 0;

  constructor() {
    effect(() => {
      const raw = this.userIds();
      const ids = (Array.isArray(raw) ? raw : raw ? [raw] : []).filter(Boolean);
      void this.load(ids);
    });
  }

  private async load(ids: string[]): Promise<void> {
    const ask = ++this.asked;
    if (ids.length === 0) {
      this.flagged.set([]);
      return;
    }
    const r = await firstValueFrom(this.http.get<{ people: PersonWorkload[] }>(`/api/workload/people?ids=${ids.join(',')}`));
    if (ask === this.asked) this.flagged.set(r.people.filter((p) => p.level !== 'OK'));
  }

  protected line(p: PersonWorkload): string {
    return this.i18n
      .t(p.level === 'OVER' ? 'workload.warnOver' : 'workload.warnNear')
      .replace('{name}', this.names()[p.userId] ?? '')
      .replace('{days}', p.days.toFixed(1));
  }
}
