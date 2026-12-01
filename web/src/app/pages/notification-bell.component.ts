import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { PopoverModule, type Popover } from 'primeng/popover';
import { I18nService } from '../core/i18n.service';
import type { MessageKey } from '../core/messages';
import { NotificationsService, type AppNotification } from '../core/notifications.service';
import { LoadFailedComponent } from './load-failed.component';
import { SkeletonComponent } from './skeleton.component';

/** Ticket steps with their own sentence; any other step uses the general one with the step's name (REQ-008 BR-14). */
const STEP_SENTENCE: Partial<Record<string, MessageKey>> = {
  WAITING_REQUESTER: 'notify.step.WAITING_REQUESTER',
  WAITING_HEAD: 'notify.step.WAITING_HEAD',
  WAITING_START: 'notify.step.WAITING_START',
  SUBMITTED: 'notify.step.SUBMITTED',
  RECHECK: 'notify.step.RECHECK',
  WAITING_TRANSFER: 'notify.step.WAITING_TRANSFER',
  REJECTED: 'notify.step.REJECTED',
  SENT_BACK: 'notify.step.SENT_BACK',
  HOLD: 'notify.step.HOLD',
};

const POSITION: Record<string, MessageKey> = { OWNER: 'projects.owner', MANAGER: 'projects.managers', SENIOR: 'projects.seniors' };

/**
 * The bell in the top bar (REQ-008 BR-9 to BR-11): unread count, the list newest first, read one, read all, delete,
 * and a click opens the related page. New ones arrive without reloading (BR-12) through NotificationsService.
 */
@Component({
  selector: 'app-notification-bell',
  imports: [DatePipe, PopoverModule, SkeletonComponent, LoadFailedComponent],
  templateUrl: './notification-bell.component.html',
})
export class NotificationBellComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly bell = inject(NotificationsService);
  private readonly router = inject(Router);

  protected badge(): string {
    const n = this.bell.unread();
    return n > 99 ? '99+' : String(n);
  }

  protected text(n: AppNotification): string {
    const d = n.data;
    const fill = (key: MessageKey) =>
      this.i18n
        .t(key)
        .replace('{actor}', n.actor?.name || this.i18n.t('history.system'))
        .replace('{task}', d['taskTitle'] ?? '')
        .replace('{status}', d['to'] ? this.i18n.t(`ticket.${d['to']}` as MessageKey) : '')
        .replace('{time}', d['dueAt'] ? new Date(d['dueAt']).toLocaleTimeString(this.i18n.locale(), { hour: '2-digit', minute: '2-digit' }) : '')
        .replace('{org}', d['organizationName'] ?? '')
        .replace('{project}', d['projectCode'] ? `${d['projectCode']} ${d['projectName'] ?? ''}`.trim() : '')
        .replace('{position}', d['position'] ? this.i18n.t(POSITION[d['position']] ?? 'projects.owner') : '')
        .replace('{roles}', this.roles(d['roles']));
    switch (n.type) {
      case 'TICKET_STEP':
        if (d['action'] === 'CREATED') return fill('notify.assigned');
        return fill(STEP_SENTENCE[d['to']] ?? 'notify.step');
      case 'TASK_ALL_DONE':
        return fill('notify.allDone');
      case 'TICKET_CANCELLED':
        return fill(d['reason'] === 'PROJECT_CLOSED' ? 'notify.cancelled.project' : 'notify.cancelled');
      case 'REMINDER':
        return fill(d['target'] === 'HEAD' ? 'notify.remind.head' : 'notify.remind.assignee');
      case 'DUE_TODAY':
        return fill('notify.dueToday');
      case 'DUE_SOON':
        return fill('notify.dueSoon');
      case 'ROLES_CHANGED':
        return fill('notify.roles');
      case 'POSITION_CHANGED':
        return fill(d['change'] === 'REMOVED' ? 'notify.position.removed' : 'notify.position.added');
      case 'INVITED':
        return fill('notify.invited');
    }
  }

  private roles(r: { admin?: boolean; executive?: boolean } | undefined): string {
    if (!r) return '';
    return [this.i18n.t('role.employee'), ...(r.admin ? [this.i18n.t('role.admin')] : []), ...(r.executive ? [this.i18n.t('role.executive')] : [])].join(', ');
  }

  protected icon(n: AppNotification): string {
    switch (n.type) {
      case 'REMINDER':
        return 'pi-megaphone';
      case 'DUE_TODAY':
      case 'DUE_SOON':
        return 'pi-clock';
      case 'TICKET_CANCELLED':
        return 'pi-times-circle';
      case 'TASK_ALL_DONE':
        return 'pi-check-circle';
      case 'ROLES_CHANGED':
        return 'pi-id-card';
      case 'POSITION_CHANGED':
        return 'pi-briefcase';
      case 'INVITED':
        return 'pi-envelope';
      default:
        return 'pi-inbox';
    }
  }

  /** Where a click goes (AC-1): the Task, the project, the members page, or the invitations. */
  private link(n: AppNotification): string | null {
    const d = n.data;
    if (d['taskId']) return `/tasks/${d['taskId']}`;
    if (n.type === 'POSITION_CHANGED' && d['projectId']) return `/projects/${d['projectId']}`;
    if (n.type === 'INVITED') return '/organizations/choose';
    return null;
  }

  protected async open(n: AppNotification, panel: Popover): Promise<void> {
    void this.bell.read(n.id);
    const to = this.link(n);
    if (to) {
      panel.hide();
      await this.router.navigateByUrl(to);
    }
  }

  protected async remove(n: AppNotification, event: Event): Promise<void> {
    event.stopPropagation();
    await this.bell.remove(n.id);
  }
}
