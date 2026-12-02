import { Component, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { I18nService } from '../core/i18n.service';
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { FillRowsDirective, SkeletonRowComponent } from './table-skeleton';
import { hours, LEVEL_SEVERITY, type TeamRow } from './workload.model';

/**
 * Team dashboard (REQ-007 BR-9 to BR-11): the people the caller may see, overloaded first. A head sees their team and
 * the teams under it, executives and admins everyone, an employee themself. Figures are as of opening the page.
 */
@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, TableModule, TagModule, FillRowsDirective, SkeletonRowComponent, LoadFailedComponent],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly http = inject(HttpClient);
  protected readonly rows = signal<TeamRow[]>([]);
  /** Loading, ready or failed (REQ-014). */
  protected readonly view = loadable();
  protected readonly hours = hours;

  protected severity(level: string) {
    return LEVEL_SEVERITY[level as keyof typeof LEVEL_SEVERITY];
  }

  async ngOnInit(): Promise<void> {
    await this.view.load(
      () => firstValueFrom(this.http.get<{ people: TeamRow[] }>('/api/workload/team')),
      (r) => this.rows.set(r.people),
    );
  }
}
