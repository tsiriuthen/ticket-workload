import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

const STORAGE_KEY = 'tw.session';

/** Extra roles beyond employee, which every member has (REQ-002 BR-1). */
export interface OrgRoles {
  admin: boolean;
  executive: boolean;
}

export type MemberStatus = 'ACTIVE' | 'INACTIVE';

export interface Membership {
  organizationId: string;
  organizationName: string;
  roles: OrgRoles;
  status: MemberStatus;
}

/** An invitation sent to the user's own email (REQ-002 BR-9). */
export interface MyInvitation {
  id: string;
  organizationId: string;
  organizationName: string;
  roles: OrgRoles;
  expiresAt: string;
}

/** Admins and executives manage members (REQ-002 BR-6); an inactive member can do nothing (BR-17). */
export function isManager(m: Membership | null): boolean {
  return !!m && m.status === 'ACTIVE' && (m.roles.admin || m.roles.executive);
}

export interface Session {
  token: string;
  email: string;
  name: string;
  /** Set once an organisation is chosen; the token then carries it (REQ-001 BR-10, design T5). */
  organization: Membership | null;
}

function load(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as Session;
    // A session saved before REQ-002 has the old single `role` and a token without roles: keep the login but
    // drop the chosen organisation, so the user chooses again and gets a token with roles and status.
    if (session.organization && !('roles' in session.organization && 'status' in session.organization)) {
      return { ...session, organization: null };
    }
    return session;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  readonly session = signal<Session | null>(load());
  readonly isLoggedIn = computed(() => this.session() !== null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly organization = computed(() => this.session()?.organization ?? null);
  readonly memberships = signal<Membership[]>([]);

  async signUp(body: Record<string, unknown>): Promise<void> {
    const r = await firstValueFrom(this.http.post<{ token: string; user: { name: string; email: string } }>('/api/accounts', body));
    this.store({ token: r.token, email: r.user.email, name: r.user.name, organization: null });
  }

  async logIn(email: string, password: string): Promise<void> {
    const r = await firstValueFrom(this.http.post<{ token: string; user: { name: string; email: string } }>('/api/session', { email, password }));
    this.store({ token: r.token, email: r.user.email, name: r.user.name, organization: null });
  }

  async loadMemberships(): Promise<Membership[]> {
    const r = await firstValueFrom(this.http.get<{ organizations: Membership[] }>('/api/me/organizations'));
    this.memberships.set(r.organizations);
    return r.organizations;
  }

  /** Invitations sent to the user's email, pending and unexpired (REQ-002 AC-2, AC-3). */
  readonly invitations = signal<MyInvitation[]>([]);

  async loadInvitations(): Promise<MyInvitation[]> {
    const r = await firstValueFrom(this.http.get<{ invitations: MyInvitation[] }>('/api/me/invitations'));
    this.invitations.set(r.invitations);
    return r.invitations;
  }

  async acceptInvitation(id: string): Promise<void> {
    await firstValueFrom(this.http.post(`/api/me/invitations/${id}/accept`, {}));
    await Promise.all([this.loadInvitations(), this.loadMemberships()]);
  }

  async declineInvitation(id: string): Promise<void> {
    await firstValueFrom(this.http.post(`/api/me/invitations/${id}/decline`, {}));
    await this.loadInvitations();
  }

  /** Choose or switch organisation without logging in again (REQ-001 AC-10). */
  async choose(organizationId: string): Promise<void> {
    const r = await firstValueFrom(this.http.post<{ token: string; organization: Membership }>('/api/session/organization', { organizationId }));
    this.useOrganizationToken(r.token, r.organization);
  }

  useOrganizationToken(token: string, organization: Membership): void {
    const current = this.session();
    if (!current) return;
    this.store({ ...current, token, organization });
  }

  /** Where a logged-in user without a chosen organisation goes (REQ-001 AC-1, AC-10, AC-11). */
  async routeAfterLogin(): Promise<void> {
    const [list] = await Promise.all([this.loadMemberships(), this.loadInvitations()]);
    await this.router.navigate([list.length === 0 ? '/welcome' : '/organizations/choose']);
  }

  /** Where to go after choosing: an inactive member sees only the inactive notice (REQ-002 BR-17, S1). */
  homeFor(m: Membership): string {
    return m.status === 'INACTIVE' ? '/inactive' : '/todo'; // REQ-005 design T7: Todo is the landing page
  }

  logOut(): void {
    this.session.set(null);
    this.memberships.set([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // the in-memory session is already cleared
    }
    void this.router.navigate(['/login']);
  }

  private store(session: Session): void {
    this.session.set(session);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch {
      // keep working with the in-memory session
    }
  }
}
