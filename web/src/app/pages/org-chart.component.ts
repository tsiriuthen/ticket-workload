import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { apiError } from '../core/http';
import { I18nService } from '../core/i18n.service';
import { isManager, SessionService, type OrgRoles } from '../core/session.service';
import { RoleBadgesComponent } from './role-badges.component';

export type Head = { kind: 'USER'; userId: string } | { kind: 'EXECUTIVES' };

export interface ChartTeam {
  id: string;
  name: string;
  parentId: string | null;
  headUserId: string;
}

export interface ChartMember {
  userId: string;
  name: string;
  email: string;
  roles: OrgRoles & { employee: true };
  teamId: string | null;
  headsTeamId: string | null;
  head: Head;
  hoursPerDay: number;
}

interface TeamNode extends ChartTeam {
  depth: number;
  children: TeamNode[];
}

/**
 * The OrgChart (REQ-003). Every active member sees the whole chart (BR-16): teams in any number of levels, each
 * head, the members of each team, and the members without a team with their head (S2). Admins and executives
 * also create, rename, move and delete teams, change heads and move members (BR-2, BR-12).
 */
@Component({
  selector: 'app-org-chart',
  imports: [FormsModule, NgTemplateOutlet, RoleBadgesComponent],
  template: `
    <section class="card">
      <h1>{{ i18n.t('chart.title') }} · {{ session.organization()?.organizationName }}</h1>
      @if (notice()) { <p class="muted" data-testid="chart-notice">{{ notice() }}</p> }
      @if (error()) { <p class="error" data-testid="chart-error">{{ error() }}</p> }

      @if (tree().length === 0) { <p class="muted" data-testid="chart-empty">{{ i18n.t('chart.empty') }}</p> }
      <ul class="tree" data-testid="chart-tree">
        @for (t of tree(); track t.id) { <ng-container *ngTemplateOutlet="teamTpl; context: { $implicit: t }" /> }
      </ul>
    </section>

    <section class="card" data-testid="no-team">
      <h2>{{ i18n.t('chart.noTeam') }}</h2>
      @if (noTeam().length === 0) { <p class="muted">{{ i18n.t('chart.noTeamEmpty') }}</p> }
      <ul class="people">
        @for (m of noTeam(); track m.userId) { <ng-container *ngTemplateOutlet="memberTpl; context: { $implicit: m, showHead: true }" /> }
      </ul>
    </section>

    @if (manager()) {
      <section class="card narrow">
        <h2>{{ i18n.t('chart.createTitle') }}</h2>
        <form (ngSubmit)="create()" novalidate>
          <label>{{ i18n.t('chart.teamName') }} <input name="teamName" data-testid="team-name" [(ngModel)]="newName" /></label>
          <label>{{ i18n.t('chart.parent') }}
            <select name="teamParent" data-testid="team-parent" [(ngModel)]="newParent">
              <option [ngValue]="null">{{ i18n.t('chart.topLevel') }}</option>
              @for (t of flat(); track t.id) { <option [ngValue]="t.id">{{ indent(t) }}{{ t.name }}</option> }
            </select>
          </label>
          <label>{{ i18n.t('chart.head') }}
            <select name="teamHead" data-testid="team-head" [(ngModel)]="newHead">
              <option [ngValue]="null">{{ i18n.t('chart.chooseHead') }}</option>
              @for (m of members(); track m.userId) { <option [ngValue]="m.userId">{{ m.name }} ({{ m.email }})</option> }
            </select>
          </label>
          <p class="muted">{{ i18n.t('chart.headNote') }}</p>
          <button type="submit" data-testid="team-create">{{ i18n.t('chart.create') }}</button>
        </form>
      </section>
    }

    <ng-template #teamTpl let-t>
      <li class="team" [attr.data-testid]="'team-' + t.name">
        <div class="team-head">
          <strong>{{ t.name }}</strong>
          <span class="muted">· {{ i18n.t('chart.head') }}:</span>
          <span [attr.data-testid]="'team-head-' + t.name">{{ nameOf(t.headUserId) }}</span>
        </div>
        @if (manager()) {
          <details class="team-manage">
            <summary [attr.data-testid]="'manage-' + t.name">{{ i18n.t('members.manage') }}</summary>
            <div class="row">
              <input #rename [value]="t.name" [attr.data-testid]="'rename-input-' + t.name" />
              <button type="button" class="secondary" [attr.data-testid]="'rename-' + t.name" (click)="patch(t.id, { name: rename.value })">{{ i18n.t('chart.rename') }}</button>
            </div>
            <div class="row">
              <span>{{ i18n.t('chart.move') }}</span>
              <select [attr.data-testid]="'parent-' + t.name" (change)="patch(t.id, { parentId: $any($event.target).value || null })">
                <option value="" [selected]="t.parentId === null">{{ i18n.t('chart.topLevel') }}</option>
                @for (p of flat(); track p.id) {
                  @if (p.id !== t.id) { <option [value]="p.id" [selected]="p.id === t.parentId">{{ indent(p) }}{{ p.name }}</option> }
                }
              </select>
            </div>
            <div class="row">
              <span>{{ i18n.t('chart.changeHead') }}</span>
              <select [attr.data-testid]="'head-' + t.name" (change)="setHead(t.id, $any($event.target).value)">
                @for (m of members(); track m.userId) { <option [value]="m.userId" [selected]="m.userId === t.headUserId">{{ m.name }} ({{ m.email }})</option> }
              </select>
            </div>
            <button type="button" class="secondary" [attr.data-testid]="'delete-' + t.name" (click)="remove(t.id)">{{ i18n.t('chart.delete') }}</button>
          </details>
        }
        <ul class="people">
          @for (m of membersOf(t.id); track m.userId) { <ng-container *ngTemplateOutlet="memberTpl; context: { $implicit: m, showHead: false }" /> }
        </ul>
        @if (t.children.length) {
          <ul class="tree">
            @for (c of t.children; track c.id) { <ng-container *ngTemplateOutlet="teamTpl; context: { $implicit: c }" /> }
          </ul>
        }
      </li>
    </ng-template>

    <ng-template #memberTpl let-m let-showHead="showHead">
      <li class="person" [attr.data-testid]="'chart-member-' + m.email">
        <span>{{ m.name }}</span>
        <app-role-badges [admin]="m.roles.admin" [executive]="m.roles.executive" />
        @if (m.headsTeamId) { <span class="role">{{ i18n.t('chart.head') }}: {{ teamName(m.headsTeamId) }}</span> }
        <span class="muted">{{ m.hoursPerDay }} {{ i18n.t('chart.hours') }}</span>
        @if (showHead) {
          <span class="muted">· {{ i18n.t('chart.reportsTo') }}: <span [attr.data-testid]="'head-of-' + m.email">{{ headLabel(m.head) }}</span></span>
        }
        @if (manager()) {
          <select class="inline" [attr.data-testid]="'move-' + m.email" [attr.aria-label]="i18n.t('chart.moveMember')" (change)="place(m.userId, $any($event.target).value || null)">
            <option value="" [selected]="m.teamId === null">{{ i18n.t('chart.outOfTeam') }}</option>
            @for (t of flat(); track t.id) { <option [value]="t.id" [selected]="t.id === m.teamId">{{ indent(t) }}{{ t.name }}</option> }
          </select>
        }
      </li>
    </ng-template>
  `,
})
export class OrgChartComponent implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly session = inject(SessionService);
  private readonly http = inject(HttpClient);

  protected readonly teams = signal<ChartTeam[]>([]);
  protected readonly members = signal<ChartMember[]>([]);
  protected readonly manager = computed(() => isManager(this.session.organization()));
  private readonly errorCode = signal<string | null>(null);
  private readonly saved = signal(false);
  protected readonly error = computed(() => (this.errorCode() ? this.i18n.code('error', this.errorCode()!) : ''));
  protected readonly notice = computed(() => (this.saved() ? this.i18n.t('chart.saved') : ''));

  protected readonly tree = computed(() => buildTree(this.teams()));
  protected readonly flat = computed(() => flatten(this.tree()));
  protected readonly noTeam = computed(() => this.members().filter((m) => m.teamId === null));

  protected newName = '';
  protected newParent: string | null = null;
  protected newHead: string | null = null;

  async ngOnInit(): Promise<void> {
    await this.reload();
  }

  private async reload(): Promise<void> {
    const chart = await firstValueFrom(this.http.get<{ teams: ChartTeam[]; members: ChartMember[] }>('/api/org-chart'));
    this.teams.set(chart.teams);
    this.members.set(chart.members);
  }

  protected membersOf(teamId: string): ChartMember[] {
    return this.members().filter((m) => m.teamId === teamId);
  }

  protected nameOf(userId: string): string {
    return this.members().find((m) => m.userId === userId)?.name ?? '';
  }

  protected teamName(teamId: string): string {
    return this.teams().find((t) => t.id === teamId)?.name ?? '';
  }

  protected headLabel(head: Head): string {
    return head.kind === 'EXECUTIVES' ? this.i18n.t('chart.executives') : this.nameOf(head.userId);
  }

  protected indent(t: TeamNode): string {
    return '  '.repeat(t.depth);
  }

  private async act(request: Promise<unknown>): Promise<void> {
    this.errorCode.set(null);
    this.saved.set(false);
    try {
      await request;
      this.saved.set(true);
    } catch (err) {
      this.errorCode.set(apiError(err).code);
    }
    // Reload either way: a refused change puts every select back to the stored value.
    this.teams.set([]);
    await this.reload();
  }

  protected async create(): Promise<void> {
    const name = this.newName.trim();
    if (!name || !this.newHead) {
      this.saved.set(false);
      this.errorCode.set('VALIDATION_FAILED');
      return;
    }
    await this.act(firstValueFrom(this.http.post('/api/teams', { name, parentId: this.newParent, headUserId: this.newHead })));
    if (!this.errorCode()) {
      this.newName = '';
      this.newParent = null;
      this.newHead = null;
    }
  }

  protected patch(teamId: string, change: { name?: string; parentId?: string | null }): Promise<void> {
    return this.act(firstValueFrom(this.http.patch(`/api/teams/${teamId}`, change)));
  }

  protected setHead(teamId: string, userId: string): Promise<void> {
    return this.act(firstValueFrom(this.http.put(`/api/teams/${teamId}/head`, { userId })));
  }

  protected remove(teamId: string): Promise<void> {
    return this.act(firstValueFrom(this.http.delete(`/api/teams/${teamId}`)));
  }

  protected place(userId: string, teamId: string | null): Promise<void> {
    return this.act(firstValueFrom(this.http.put(`/api/members/${userId}/team`, { teamId })));
  }
}

function buildTree(teams: ChartTeam[]): TeamNode[] {
  const byParent = new Map<string | null, ChartTeam[]>();
  for (const t of teams) byParent.set(t.parentId, [...(byParent.get(t.parentId) ?? []), t]);
  const grow = (parentId: string | null, depth: number): TeamNode[] =>
    (byParent.get(parentId) ?? []).map((t) => ({ ...t, depth, children: grow(t.id, depth + 1) }));
  return grow(null, 0);
}

function flatten(nodes: TeamNode[]): TeamNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}
