import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { PrimeTemplate, type TreeNode } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { OrganizationChartModule } from 'primeng/organizationchart';
import { SelectModule } from 'primeng/select';
import { apiError } from '../core/http';
import { initials } from '../core/initials';
import { I18nService } from '../core/i18n.service';
import { isManager, SessionService, type OrgRoles } from '../core/session.service';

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
  imports: [FormsModule, NgTemplateOutlet, PrimeTemplate, ButtonModule, InputTextModule, OrganizationChartModule, SelectModule],
  template: `
    <div class="chart-layout">
    <section class="card chart-main">
      <h1>{{ i18n.t('chart.title') }} · {{ session.organization()?.organizationName }}</h1>
      @if (notice()) { <p class="muted" data-testid="chart-notice">{{ notice() }}</p> }
      @if (error()) { <p class="error" data-testid="chart-error">{{ error() }}</p> }

      @if (diagram().length) {
        <div class="diagram" aria-hidden="true">
          <p-organizationchart [value]="diagram()">
            <ng-template let-node pTemplate="default">
              <div class="oc-node" [class.oc-root]="node.data.root">
                <div class="oc-name">{{ node.label }}</div>
                @if (node.data.head) {
                  <div class="oc-lead"><span class="avatar">{{ initialsOf(node.data.head) }}</span>{{ node.data.head }}</div>
                }
                @if (node.data.count !== null) { <div class="oc-count">{{ node.data.count }} {{ i18n.t('chart.members') }}</div> }
              </div>
            </ng-template>
          </p-organizationchart>
        </div>
      }

      @if (tree().length === 0) { <p class="muted" data-testid="chart-empty">{{ i18n.t('chart.empty') }}</p> }
      <ul class="tree" data-testid="chart-tree">
        @for (t of tree(); track t.id) { <ng-container *ngTemplateOutlet="teamTpl; context: { $implicit: t }" /> }
      </ul>
    </section>
    <aside class="chart-side">
      @if (manager()) {
        <section class="card">
          <h2>{{ i18n.t('chart.createTitle') }}</h2>
          <form (ngSubmit)="create()" novalidate>
            <label>{{ i18n.t('chart.teamName') }} <input pInputText name="teamName" data-testid="team-name" [(ngModel)]="newName" /></label>
            <label>{{ i18n.t('chart.parent') }}
              <p-select name="teamParent" data-testid="team-parent" [options]="parentOptions()" optionLabel="label" optionValue="value"
                [(ngModel)]="newParent" appendTo="body" fluid />
            </label>
            <label>{{ i18n.t('chart.head') }}
              <p-select name="teamHead" data-testid="team-head" [options]="personOptions()" optionLabel="label" optionValue="value"
                [(ngModel)]="newHead" [placeholder]="i18n.t('chart.chooseHead')" [filter]="true" appendTo="body" fluid />
            </label>
            <p class="muted">{{ i18n.t('chart.headNote') }}</p>
            <button pButton type="submit" data-testid="team-create">{{ i18n.t('chart.create') }}</button>
          </form>
        </section>
      }
      <section class="card" data-testid="no-team">
        <h2>{{ i18n.t('chart.noTeam') }}</h2>
        @if (noTeam().length === 0) { <p class="muted">{{ i18n.t('chart.noTeamEmpty') }}</p> }
        <ul class="people">
          @for (m of noTeam(); track m.userId) { <ng-container *ngTemplateOutlet="memberTpl; context: { $implicit: m, showHead: true }" /> }
        </ul>
      </section>
    </aside>
    </div>

    <ng-template #teamTpl let-t>
      <li class="team" [attr.data-testid]="'team-' + t.name">
        <div class="team-head">
          <span class="team-name">{{ t.name }}</span>
          <span class="team-count">{{ membersOf(t.id).length }} {{ i18n.t('chart.members') }}</span>
          <span class="spacer"></span>
          <span class="team-lead">
            <span class="avatar" aria-hidden="true">{{ initialsOf(nameOf(t.headUserId)) }}</span>
            <span class="muted">{{ i18n.t('chart.head') }}</span>
            <strong [attr.data-testid]="'team-head-' + t.name">{{ nameOf(t.headUserId) }}</strong>
          </span>
        </div>
        @if (manager()) {
          <details class="team-manage">
            <summary [attr.data-testid]="'manage-' + t.name">{{ i18n.t('members.manage') }}</summary>
            <div class="row">
              <input pInputText #rename [value]="t.name" [attr.data-testid]="'rename-input-' + t.name" />
              <button pButton type="button" severity="secondary" [outlined]="true" [attr.data-testid]="'rename-' + t.name" (click)="patch(t.id, { name: rename.value })">{{ i18n.t('chart.rename') }}</button>
            </div>
            <div class="row">
              <span class="label">{{ i18n.t('chart.move') }}</span>
              <p-select [attr.data-testid]="'parent-' + t.name" [attr.data-value]="t.parentId ?? ''" [options]="parentOptions(t.id)" optionLabel="label" optionValue="value"
                [ngModel]="t.parentId" (onChange)="patch(t.id, { parentId: $event.value })" appendTo="body" />
            </div>
            <div class="row">
              <span class="label">{{ i18n.t('chart.changeHead') }}</span>
              <p-select [attr.data-testid]="'head-' + t.name" [attr.data-value]="t.headUserId" [options]="personOptions()" optionLabel="label" optionValue="value"
                [ngModel]="t.headUserId" (onChange)="setHead(t.id, $event.value)" [filter]="true" appendTo="body" />
            </div>
            <button pButton type="button" severity="danger" [text]="true" [attr.data-testid]="'delete-' + t.name" (click)="remove(t.id)">{{ i18n.t('chart.delete') }}</button>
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
        <span class="avatar" aria-hidden="true">{{ initialsOf(m.name) }}</span>
        <span class="name">{{ m.name }}</span>
        @if (m.roles.admin) { <span class="role role--admin">{{ i18n.t('role.admin') }}</span> }
        @if (m.roles.executive) { <span class="role role--executive">{{ i18n.t('role.executive') }}</span> }
        @if (m.headsTeamId) { <span class="role role--head">{{ i18n.t('chart.head') }}: {{ teamName(m.headsTeamId) }}</span> }
        <span class="hours-chip">{{ m.hoursPerDay }} {{ i18n.t('chart.hours') }}</span>
        @if (showHead) {
          <span class="reports">{{ i18n.t('chart.reportsTo') }}: <span [attr.data-testid]="'head-of-' + m.email">{{ headLabel(m.head) }}</span></span>
        }
        @if (manager()) {
          <p-select class="inline push" size="small" [attr.data-testid]="'move-' + m.email" [attr.data-value]="m.teamId ?? ''" [ariaLabel]="i18n.t('chart.moveMember')"
            [options]="moveOptions()" optionLabel="label" optionValue="value" [ngModel]="m.teamId" (onChange)="place(m.userId, $event.value)" appendTo="body" />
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

  /** Options for the PrimeNG selects, kept as stable arrays so the selects do not rebuild on every check. */
  private readonly allParents = computed(() => [
    { label: this.i18n.t('chart.topLevel'), value: null as string | null },
    ...this.flat().map((t) => ({ label: this.indent(t) + t.name, value: t.id as string | null })),
  ]);
  private readonly parentsExcluding = computed(
    () => new Map(this.flat().map((t) => [t.id, this.allParents().filter((o) => o.value !== t.id)])),
  );
  protected readonly moveOptions = computed(() => [
    { label: this.i18n.t('chart.outOfTeam'), value: null as string | null },
    ...this.flat().map((t) => ({ label: this.indent(t) + t.name, value: t.id as string | null })),
  ]);
  protected readonly personOptions = computed(() => this.members().map((m) => ({ label: m.name + ' (' + m.email + ')', value: m.userId })));

  /** Teams-only diagram for the overview (PrimeNG OrganizationChart), under the organisation name. */
  protected readonly diagram = computed<TreeNode[]>(() => {
    if (this.tree().length === 0) return [];
    const toNode = (t: TeamNode): TreeNode => ({
      label: t.name,
      expanded: true,
      data: { head: this.nameOf(t.headUserId), count: this.membersOf(t.id).length, root: false },
      children: t.children.map(toNode),
    });
    return [{
      label: this.session.organization()?.organizationName ?? '',
      expanded: true,
      data: { head: null, count: null, root: true },
      children: this.tree().map(toNode),
    }];
  });

  protected parentOptions(excludeTeamId?: string) {
    return excludeTeamId ? (this.parentsExcluding().get(excludeTeamId) ?? this.allParents()) : this.allParents();
  }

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

  protected initialsOf(name: string): string {
    return initials(name);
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
