import { Component, inject, input, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { I18nService } from '../core/i18n.service';
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { FillRowsDirective, SkeletonRowComponent } from './table-skeleton';
import { NewTaskDialogComponent } from './new-task-dialog.component';
import { PRIORITY_SEVERITY, TASK_SEVERITY, TICKET_SEVERITY, type ListItem } from './tasks.model';

/**
 * Todo and Follow up (REQ-005 BR-23, BR-24): one row per Ticket. Todo holds the Tickets waiting for the caller;
 * Follow up the ones they are involved in where it is not their turn. Which list comes from the route data.
 */
@Component({
  selector: 'app-task-list',
  imports: [DatePipe, RouterLink, ButtonModule, TableModule, TagModule, NewTaskDialogComponent, FillRowsDirective, SkeletonRowComponent, LoadFailedComponent],
  templateUrl: './task-list.component.html',
})
export class TaskListComponent implements OnInit {
  /** Route data (withComponentInputBinding). */
  readonly which = input<'todo' | 'follow-up'>('todo');
  protected readonly i18n = inject(I18nService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  protected readonly items = signal<ListItem[]>([]);
  /** Loading, ready or failed (REQ-014). */
  protected readonly view = loadable();
  protected readonly creating = signal(false);

  protected readonly ticketSeverity = (s: string) => TICKET_SEVERITY[s as keyof typeof TICKET_SEVERITY];
  protected readonly taskSeverity = (s: string) => TASK_SEVERITY[s as keyof typeof TASK_SEVERITY];
  protected readonly prioritySeverity = (s: string) => PRIORITY_SEVERITY[s as keyof typeof PRIORITY_SEVERITY];

  async ngOnInit(): Promise<void> {
    await this.view.load(
      () => firstValueFrom(this.http.get<{ items: ListItem[] }>(`/api/me/${this.which()}`)),
      (r) => this.items.set(r.items),
    );
  }

  protected async opened(taskId: string): Promise<void> {
    await this.router.navigate(['/tasks', taskId]);
  }
}
