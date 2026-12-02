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
import { loadable } from '../core/loadable';
import { LoadFailedComponent } from './load-failed.component';
import { SkeletonComponent } from './skeleton.component';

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
  imports: [FormsModule, NgTemplateOutlet, PrimeTemplate, ButtonModule, InputTextModule, OrganizationChartModule, SelectModule, SkeletonComponent, LoadFailedComponent],
  templateUrl: './org-chart.component.html',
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

  /** The chart; a reload after a change shows the skeleton (REQ-014 BR-2, BR-12). */
  protected readonly view = loadable();

  private reload(): Promise<void> {
    return this.view.load(
      () => firstValueFrom(this.http.get<{ teams: ChartTeam[]; members: ChartMember[] }>('/api/org-chart')),
      (chart) => {
        this.teams.set(chart.teams);
        this.members.set(chart.members);
      },
    );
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
