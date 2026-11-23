// Shared fixture and steps for the Task e2e suites (REQ-005, REQ-006): an organisation with an active project and
// two top-level teams, A (ha, a1) and B (hb, b1, b2), built through the API.
import { expect, type Page } from '@playwright/test';
import { api, logIn, unique, type Account, type Member, type Organization } from './api';

export interface Setup {
  admin: Account;
  org: Organization;
  projectId: string;
  ha: Member;
  hb: Member;
  a1: Member;
  b1: Member;
  b2: Member;
  teamB: string;
  team: (name: string, headUserId: string, parentId?: string | null) => Promise<string>;
  place: (userId: string, teamId: string | null) => Promise<void>;
  project: (action?: 'PUBLISH' | 'HOLD' | 'CLOSE' | null) => Promise<string>;
}

/** An organisation (code ABC) with an active project and two top-level teams: A (ha, a1) and B (hb, b1, b2). */
export async function setup(label: string): Promise<Setup> {
  const admin = await api.signUp(label);
  const org = await api.createOrg(admin, unique(`${label} Co`), 'sample-small', 'ABC');
  const team = async (name: string, headUserId: string, parentId: string | null = null) => {
    const r = await api.call('POST', '/teams', { name, parentId, headUserId }, org.token);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    return r.body.team.id as string;
  };
  const place = async (userId: string, teamId: string | null) => {
    const r = await api.call('PUT', `/members/${userId}/team`, { teamId }, org.token);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  };
  const project = async (action: 'PUBLISH' | 'HOLD' | 'CLOSE' | null = 'PUBLISH') => {
    const r = await api.call('POST', '/projects', { name: unique('P'), startDate: '2026-01-01', ownerUserId: admin.id }, org.token);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    if (action) expect((await api.call('POST', `/projects/${r.body.project.id}/status`, { action }, org.token)).status).toBe(200);
    return r.body.project.id as string;
  };
  const [ha, hb, a1, b1, b2] = await Promise.all(['ha', 'hb', 'a1', 'b1', 'b2'].map((w) => api.addMember(org, `${label}-${w}`)));
  const teamA = await team('A', ha!.id);
  const teamB = await team('B', hb!.id);
  await place(a1!.id, teamA);
  await place(b1!.id, teamB);
  await place(b2!.id, teamB);
  return { admin, org, projectId: await project(), ha: ha!, hb: hb!, a1: a1!, b1: b1!, b2: b2!, teamB, team, place, project };
}

export async function openTask(s: Setup, token: string, assigneeUserIds: string[], extra: Record<string, unknown> = {}, projectId = s.projectId) {
  const r = await api.call('POST', '/tasks', { projectId, title: 'Fix the report', details: 'Numbers are off', assigneeUserIds, ...extra }, token);
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.task.id as string;
}

export async function ticketId(taskId: string, token: string, assigneeId: string): Promise<string> {
  const r = await api.call('GET', `/tasks/${taskId}`, undefined, token);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.tickets.find((t: any) => t.assignee.userId === assigneeId).id;
}

export async function step(ticket: string, path: string, token: string, data?: object) {
  const r = await api.call('POST', `/tickets/${ticket}/${path}`, data ?? {}, token);
  expect(r.status, `${path}: ${JSON.stringify(r.body)}`).toBe(200);
}

/** Estimate (assignee) and approve the time (Requester) through the API. */
export async function toHead(ticket: string, assignee: Member, requesterToken: string) {
  await step(ticket, 'estimate', assignee.orgToken, { hours: 4, minutes: 0 });
  await step(ticket, 'approve-time', requesterToken);
}

/** Log in and choose the organisation; Todo is the landing page (design T7). */
export async function enter(page: Page, who: Account, org: Organization) {
  await logIn(page, who.email);
  await expect(page).toHaveURL(/\/organizations\/choose$/);
  await page.getByTestId(`choose-${org.name}`).click();
  await expect(page).toHaveURL(/\/todo$/);
}

/** The label of the setup project in the New task picker: code and name. */
export async function projectLabel(s: Setup): Promise<string> {
  const p = (await api.call('GET', `/projects/${s.projectId}`, undefined, s.org.token)).body.project;
  return `${p.code} ${p.name}`;
}

export async function openTaskPage(page: Page, taskId: string) {
  await page.goto(`/tasks/${taskId}`);
}

export const ticketStatus = (page: Page, userId: string) => page.getByTestId(`ticket-status-${userId}`);

export async function press(page: Page, action: string, userId: string) {
  await page.getByTestId(`act-${action}-${userId}`).click();
}
