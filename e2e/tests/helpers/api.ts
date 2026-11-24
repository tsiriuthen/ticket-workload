import { expect, request, type APIRequestContext, type Locator, type Page } from '@playwright/test';

// Test data is created through the API, so each test sets up exactly what it needs and does not depend
// on other tests. Emails and organisation names carry a run id, so the suite can run again on the same database.

export const API_URL = process.env.API_URL ?? 'http://localhost:3100';
export const PASSWORD = 'Abcd123!';
const RUN = Date.now().toString(36);
let counter = 0;

export function unique(label: string): string {
  counter += 1;
  return `${label} ${RUN}-${counter}`;
}

export function uniqueEmail(label: string): string {
  counter += 1;
  return `${label}-${RUN}-${counter}@example.com`.toLowerCase();
}

export interface Account {
  email: string;
  token: string;
  id: string;
}

export interface Member extends Account {
  /** Token for the organisation the member joined, issued after accepting (REQ-002). */
  orgToken: string;
}

export interface Organization {
  id: string;
  name: string;
  token: string;
  trialGranted: boolean;
}

async function call(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, data?: unknown, token?: string) {
  const ctx: APIRequestContext = await request.newContext({ baseURL: API_URL });
  const res = await ctx.fetch(path, { method, data, headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const body = await res.json().catch(() => ({}));
  const status = res.status();
  await ctx.dispose();
  return { status, body };
}

export const api = {
  call,

  async signUp(label: string): Promise<Account> {
    const email = uniqueEmail(label);
    const res = await call('POST', '/accounts', {
      name: label,
      email,
      password: PASSWORD,
      phoneCountry: 'TH',
      phoneNumber: '0812345678',
      acceptedPolicy: true,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return { email, token: res.body.token, id: res.body.user.id };
  },

  /** REQ-002: invite an email into the organisation of `orgToken`. */
  async invite(orgToken: string, email: string, roles: { admin?: boolean; executive?: boolean } = {}) {
    const res = await call('POST', '/invitations', { email, ...roles }, orgToken);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.invitation as { id: string; email: string; createdAt: string; expiresAt: string; roles: { admin: boolean; executive: boolean } };
  },

  /** REQ-002: choose an organisation; returns a token carrying the current roles and status. */
  async choose(account: Account, organizationId: string): Promise<string> {
    const res = await call('POST', '/session/organization', { organizationId }, account.token);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body.token;
  },

  /** REQ-002: sign up, get invited, accept and choose; the shortest way to an organisation member. */
  async addMember(org: Organization, label: string, roles: { admin?: boolean; executive?: boolean } = {}): Promise<Member> {
    const account = await api.signUp(label);
    const inv = await api.invite(org.token, account.email, roles);
    const acc = await call('POST', `/me/invitations/${inv.id}/accept`, undefined, account.token);
    expect(acc.status, JSON.stringify(acc.body)).toBe(200);
    return { ...account, orgToken: await api.choose(account, org.id) };
  },

  /** REQ-001 v5: the organisation code is required (3–5 English letters). */
  async createOrg(account: Account, name: string, packageCode = 'sample-small', code = 'TST'): Promise<Organization> {
    const res = await call('POST', '/organizations', { name, code, packageCode }, account.token);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return { id: res.body.organization.id, name: res.body.organization.name, token: res.body.token, trialGranted: res.body.subscription.trialGranted };
  },
};

/** Log in through the UI and wait for the page that follows. */
export async function logIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto('/login');
  await page.getByTestId('login-email').fill(email);
  await page.getByTestId('login-password').fill(password);
  await page.getByTestId('login-submit').click();
}

/**
 * Choose an option in a PrimeNG select (p-select): open it, then click the option with this label.
 * Labels may be indented with non-breaking spaces (team levels), so leading space is ignored.
 */
export async function pick(page: Page, select: Locator, label: string): Promise<void> {
  await select.click();
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await page.getByRole('option', { name: new RegExp(`^\\s*${escaped}$`) }).click();
}

/** Members page: open the member page of one member, where admins and executives edit (REQ-007 design T3). */
export async function openEdit(page: Page, email: string): Promise<void> {
  await page.getByTestId(`edit-${email}`).click();
  await expect(page.getByTestId('member-dialog')).toBeVisible();
}

/** Member page: go back to the members list. */
export async function backToMembers(page: Page): Promise<void> {
  await page.getByTestId('member-back').click();
  await expect(page.getByTestId('members-table')).toBeVisible();
}

/** Member page: save the edits. */
export async function saveEdit(page: Page): Promise<void> {
  await page.getByTestId('edit-save').click();
}

/** Members page: show the pending invitations tab. */
export async function openPendingTab(page: Page): Promise<void> {
  await page.getByTestId('tab-pending').click();
}
