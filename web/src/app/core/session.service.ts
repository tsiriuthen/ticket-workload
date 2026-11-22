import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

const STORAGE_KEY = 'tw.session';

export interface Membership {
  organizationId: string;
  organizationName: string;
  role: 'ORG_ADMIN';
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
    return raw ? (JSON.parse(raw) as Session) : null;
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
    const list = await this.loadMemberships();
    await this.router.navigate([list.length === 0 ? '/welcome' : '/organizations/choose']);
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
