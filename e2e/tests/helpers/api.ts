import { expect, request, type APIRequestContext, type Page } from '@playwright/test';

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
}

export interface Organization {
  id: string;
  name: string;
  token: string;
  trialGranted: boolean;
}

async function call(method: 'GET' | 'POST' | 'PUT', path: string, data?: unknown, token?: string) {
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
    return { email, token: res.body.token };
  },

  async createOrg(account: Account, name: string, packageCode = 'sample-small'): Promise<Organization> {
    const res = await call('POST', '/organizations', { name, packageCode }, account.token);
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
