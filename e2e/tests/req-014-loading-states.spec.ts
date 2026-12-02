// REQ-014: loading states (skeleton while loading, result after loading, failure with Try again)
// Plan: e2e/specs/req-014-loading-states.md · Spec change: openspec/changes/archive/2026-12-02-req-014-loading-states
// Every test is tagged with the requirement and the acceptance criterion it proves.
// Written during delivery and run at the final verification before release (CLAUDE.md G4).
// Loads are held with page.route so the loading state stays on screen while it is checked, then released.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { api, logIn } from './helpers/api';
import { enter, openTask, setup, type Setup } from './helpers/tasks';

const WAIT = { timeout: 15_000 };
/** One skeleton row or line in px (SKELETON_ROW_PX in web/src/app/pages/skeleton.component.ts). */
const ROW = 48;

/**
 * Hold every GET that matches until the returned function is called; later requests pass straight through.
 * A route added later wins over an earlier one, so a test can hold the same address again.
 */
async function hold(page: Page, url: string | RegExp): Promise<() => void> {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route(url, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    await gate;
    await route.fallback();
  });
  return release;
}

/** Fail the first matching GET, hold the next ones until released (AC-7). */
async function failOnceThenHold(page: Page, url: string | RegExp): Promise<() => void> {
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route(url, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    calls += 1;
    if (calls === 1) return route.abort('failed');
    await gate;
    await route.fallback();
  });
  return release;
}

/** The skeleton reaches the bottom of the visible area (BR-4): its last row ends within one row of the bottom. */
async function expectFillsView(page: Page, last: Locator) {
  const box = await last.boundingBox();
  const view = page.viewportSize()!;
  expect(box, 'skeleton is on screen').not.toBeNull();
  expect(box!.y + box!.height).toBeGreaterThanOrEqual(view.height - ROW);
}

const skeletonRows = (page: Page, table: Locator) => table.locator('tr.skeleton-row');

/**
 * The live region of a skeleton (BR-7). A part skeleton (`app-skeleton`) is itself the `role="status"` element;
 * a table's first skeleton row holds it in a cell. getByRole searches descendants only, so match both.
 */
const statusOf = (page: Page, skeleton: Locator) => skeleton.and(page.getByRole('status')).or(skeleton.getByRole('status'));

async function setLang(page: Page, lang: 'th' | 'en') {
  await page.evaluate((l) => localStorage.setItem('tw.lang', l), lang);
}

/** b1 has one Ticket waiting in Todo; b2 has none. */
async function withWork(label: string): Promise<{ s: Setup; title: string }> {
  const s = await setup(label);
  const title = `Loading check ${label}`;
  await openTask(s, s.a1.orgToken, [s.b1.id], { title });
  return { s, title };
}

test.describe('REQ-014 loading states', { tag: '@REQ-014' }, () => {
  test('Todo shows its header and skeleton rows at once, filling the view, with no empty message', { tag: '@AC-1' }, async ({ page }) => {
    const { s } = await withWork('r14ac1');
    await enter(page, s.b2, s.org);
    const release = await hold(page, '**/api/me/todo');
    await page.goto('/todo');
    const table = page.getByTestId('todo-table');
    await expect(page.getByTestId('todo-loading')).toBeVisible();
    await expect(table.getByRole('columnheader').first()).toBeVisible();
    await expect(page.getByTestId('todo-empty')).toHaveCount(0);
    // no text or data in the skeleton (BR-3): the only text is the screen-reader label
    await expect(table.locator('tbody')).toHaveText('กำลังโหลด');
    await expectFillsView(page, skeletonRows(page, table).last());
    release();
  });

  test('data replaces the skeleton', { tag: '@AC-2' }, async ({ page }) => {
    const { s, title } = await withWork('r14ac2');
    await enter(page, s.b1, s.org);
    const release = await hold(page, '**/api/me/todo');
    await page.goto('/todo');
    await expect(page.getByTestId('todo-loading')).toBeVisible();
    release();
    await expect(page.getByTestId('todo-table')).toContainText(title, WAIT);
    await expect(page.getByTestId('todo-loading')).toHaveCount(0);
    await expect(skeletonRows(page, page.getByTestId('todo-table'))).toHaveCount(0);
  });

  test('the empty message replaces the skeleton when there is no work', { tag: '@AC-3' }, async ({ page }) => {
    const { s } = await withWork('r14ac3');
    await enter(page, s.b2, s.org);
    const release = await hold(page, '**/api/me/todo');
    await page.goto('/todo');
    await expect(page.getByTestId('todo-loading')).toBeVisible();
    release();
    await expect(page.getByTestId('todo-empty')).toHaveText('ไม่มีงานที่รอคุณ', WAIT);
    await expect(page.getByTestId('todo-loading')).toHaveCount(0);
  });

  test('every table in scope shows its real header and skeleton rows while loading', { tag: '@AC-4' }, async ({ page }) => {
    const { s } = await withWork('r14ac4');
    await enter(page, s.admin, s.org);
    const tables: { url: string; api: string; table: string; loading: string; tab?: string }[] = [
      { url: '/todo', api: '**/api/me/todo', table: 'todo-table', loading: 'todo-loading' },
      { url: '/follow-up', api: '**/api/me/follow-up', table: 'follow-up-table', loading: 'follow-up-loading' },
      { url: '/dashboard', api: '**/api/workload/team', table: 'dashboard-table', loading: 'dashboard-loading' },
      { url: '/members', api: '**/api/members', table: 'members-table', loading: 'members-loading' },
      { url: '/projects', api: '**/api/projects**', table: 'tabpanel', loading: 'projects-loading' },
      { url: '/projects', api: '**/api/projects**', table: 'tabpanel', loading: 'projects-archive-loading', tab: 'tab-archive' },
      { url: `/projects/${s.projectId}`, api: '**/api/workload/projects/*', table: 'project-tasks-table', loading: 'project-tasks-loading' },
    ];
    for (const t of tables) {
      await test.step(t.loading, async () => {
        const release = await hold(page, t.api);
        await page.goto(t.url);
        if (t.tab) await page.getByTestId(t.tab).click();
        const table = t.table === 'tabpanel' ? page.getByRole('tabpanel') : page.getByTestId(t.table);
        await expect(table.getByTestId(t.loading)).toBeVisible();
        await expect(table.getByRole('columnheader').first()).toBeVisible();
        await expect(table.locator('tbody')).toHaveText('กำลังโหลด');
        await expectFillsView(page, table.locator('tr.skeleton-row').last());
        release();
        await expect(table.getByTestId(t.loading)).toHaveCount(0, WAIT);
      });
    }
  });

  test('Projects never shows "no projects" while loading', { tag: '@AC-5' }, async ({ page }) => {
    const { s } = await withWork('r14ac5');
    await enter(page, s.admin, s.org);
    const release = await hold(page, '**/api/projects**');
    await page.goto('/projects');
    await expect(page.getByTestId('projects-loading')).toBeVisible();
    await expect(page.getByText('ยังไม่มีโปรเจกต์')).toHaveCount(0);
    await expect(page.getByTestId('projects-empty')).toHaveCount(0);
    release();
    await expect(page.getByRole('tabpanel').getByRole('row').nth(1)).toBeVisible(WAIT);
    // after loading, the Archive tab rightly says it is empty (same test id); check the project list on screen
    await expect(page.getByRole('tabpanel').getByTestId('projects-empty')).toHaveCount(0);
  });

  test('a screen reader hears "กำลังโหลด" in Thai and "Loading" in English', { tag: '@AC-6' }, async ({ page }) => {
    const { s } = await withWork('r14ac6');
    await enter(page, s.b1, s.org);
    let release = await hold(page, '**/api/me/todo');
    await page.goto('/todo');
    await expect(statusOf(page, page.getByTestId('todo-loading'))).toHaveText('กำลังโหลด');
    release();

    await setLang(page, 'en');
    release = await hold(page, '**/api/me/todo');
    await page.reload();
    await expect(statusOf(page, page.getByTestId('todo-loading'))).toHaveText('Loading');
    release();
    await setLang(page, 'th');
  });

  test('a failed load shows the message and Try again, which shows the skeleton then the data', { tag: '@AC-7' }, async ({ page }) => {
    const { s, title } = await withWork('r14ac7');
    await enter(page, s.b1, s.org);
    let release = await failOnceThenHold(page, '**/api/me/todo');
    await page.goto('/todo');
    await expect(page.getByTestId('todo-load-failed')).toContainText('โหลดข้อมูลไม่สำเร็จ', WAIT);
    await expect(page.getByTestId('todo-retry')).toHaveText('ลองใหม่');
    await expect(page.getByTestId('todo-loading')).toHaveCount(0);
    await page.getByTestId('todo-retry').click();
    await expect(page.getByTestId('todo-loading')).toBeVisible();
    await expect(page.getByTestId('todo-load-failed')).toHaveCount(0);
    release();
    await expect(page.getByTestId('todo-table')).toContainText(title, WAIT);

    await setLang(page, 'en');
    release = await failOnceThenHold(page, '**/api/me/todo');
    await page.reload();
    await expect(page.getByTestId('todo-load-failed')).toContainText('Could not load the data', WAIT);
    await expect(page.getByTestId('todo-retry')).toHaveText('Try again');
    release();
    await setLang(page, 'th');
  });

  test('changing a role reloads with the skeleton, then shows the updated data', { tag: '@AC-8' }, async ({ page }) => {
    const { s } = await withWork('r14ac8');
    await enter(page, s.admin, s.org);
    await page.goto('/members');
    await expect(page.getByTestId(`member-${s.b1.email}`)).toBeVisible(WAIT);
    // The role is changed on the member's page, opened from the Members table (REQ-007 design T3).
    await page.getByTestId(`edit-${s.b1.email}`).click();
    await expect(page.getByTestId('member-dialog')).toBeVisible(WAIT);
    await page.getByTestId(`executive-${s.b1.email}`).check();
    let release = await hold(page, '**/api/members');
    await page.getByTestId('edit-save').click();
    await expect(page.getByTestId('member-loading')).toBeVisible(WAIT);
    release();
    await expect(page.getByTestId('members-notice')).toBeVisible(WAIT);
    await expect(page.getByTestId('member-loading')).toHaveCount(0);

    // Back on the Members table, it loads again with the skeleton, then shows the new role.
    release = await hold(page, '**/api/members');
    await page.getByTestId('member-back').click();
    await expect(page.getByTestId('members-loading')).toBeVisible(WAIT);
    release();
    await expect(page.getByTestId(`member-${s.b1.email}`).getByTestId('role-executive')).toBeVisible(WAIT);
  });

  test('Todo on a phone shows the header and skeleton rows', { tag: '@AC-9' }, async ({ page }) => {
    const { s } = await withWork('r14ac9');
    await page.setViewportSize({ width: 390, height: 844 });
    await enter(page, s.b1, s.org);
    const release = await hold(page, '**/api/me/todo');
    await page.goto('/todo');
    const table = page.getByTestId('todo-table');
    await expect(page.getByTestId('todo-loading')).toBeVisible();
    await expect(table.getByRole('columnheader').first()).toBeVisible();
    await expect(page.getByTestId('todo-empty')).toHaveCount(0);
    await expectFillsView(page, skeletonRows(page, table).last());
    release();
  });

  test('every other part that loads data shows a skeleton that fills it, with no empty message', { tag: '@AC-10' }, async ({ page, browser }) => {
    const { s } = await withWork('r14ac10');
    const taskId = await openTask(s, s.a1.orgToken, [s.b1.id], { title: 'AC-10 detail' });
    await enter(page, s.admin, s.org);

    const pages: { url: string; api: string; loading: string; fills?: boolean; empty?: string }[] = [
      { url: '/organizations/choose', api: '**/api/me/organizations', loading: 'choose-loading', fills: true },
      { url: '/organizations/new', api: '**/api/packages', loading: 'packages-loading' },
      { url: '/status', api: '**/api/subscription', loading: 'status-loading', fills: true },
      { url: '/settings/organization', api: `**/api/organizations/${s.org.id}`, loading: 'settings-loading' },
      { url: `/members/${s.b1.id}`, api: '**/api/members', loading: 'member-loading', fills: true },
      { url: '/org-chart', api: '**/api/org-chart', loading: 'chart-loading', fills: true, empty: 'chart-empty' },
      { url: `/projects/${s.projectId}`, api: `**/api/projects/${s.projectId}`, loading: 'project-loading', fills: true },
      { url: `/tasks/${taskId}`, api: `**/api/tasks/${taskId}`, loading: 'task-loading', fills: true },
    ];
    for (const p of pages) {
      await test.step(p.loading, async () => {
        const release = await hold(page, p.api);
        await page.goto(p.url);
        const skeleton = page.getByTestId(p.loading);
        await expect(skeleton).toBeVisible();
        await expect(statusOf(page, skeleton)).toHaveText('กำลังโหลด');
        if (p.empty) await expect(page.getByTestId(p.empty)).toHaveCount(0);
        if (p.fills) await expectFillsView(page, skeleton.locator('p-skeleton').last());
        release();
        await expect(skeleton).toHaveCount(0, WAIT);
      });
    }

    await test.step('bell panel', async () => {
      const release = await hold(page, '**/api/notifications');
      await page.goto('/todo');
      await page.getByTestId('bell').click();
      await expect(page.getByTestId('bell-panel').getByTestId('notify-loading')).toBeVisible();
      await expect(page.getByTestId('bell-empty')).toHaveCount(0);
      release();
      await expect(page.getByTestId('notify-loading')).toHaveCount(0, WAIT);
      await page.keyboard.press('Escape');
    });

    await test.step('new Task dialog lists', async () => {
      await page.goto('/todo');
      await expect(page.getByTestId('task-new')).toBeVisible(WAIT);
      const releaseMembers = await hold(page, '**/api/members');
      const releaseProjects = await hold(page, '**/api/projects');
      await page.getByTestId('task-new').click();
      await expect(page.getByTestId('new-task-project-loading')).toBeVisible();
      await expect(page.getByTestId('new-task-assignees-loading')).toBeVisible();
      releaseMembers();
      releaseProjects();
      await expect(page.getByTestId('new-task-assignees')).toBeVisible(WAIT);
      await page.keyboard.press('Escape');
    });

    await test.step('overload warning while asking', async () => {
      const release = await hold(page, '**/api/workload/people**');
      await page.getByTestId('task-new').click();
      await page.getByTestId('new-task-assignees').click();
      await page.getByRole('option').first().click();
      await expect(page.getByTestId('overload-loading')).toBeVisible();
      release();
      await expect(page.getByTestId('overload-loading')).toHaveCount(0, WAIT);
      await page.keyboard.press('Escape');
    });

    await test.step('inactive notice', async () => {
      expect((await api.call('POST', `/members/${s.b2.id}/inactivate`, undefined, s.org.token)).status).toBe(200);
      const other = await browser.newPage();
      await logIn(other, s.b2.email);
      await other.getByTestId(`choose-${s.org.name}`).click();
      await expect(other).toHaveURL(/\/inactive$/, WAIT);
      const release = await hold(other, '**/api/me/membership');
      await other.reload();
      await expect(other.getByTestId('inactive-loading')).toBeVisible();
      release();
      await expect(other.getByTestId('inactive-loading')).toHaveCount(0, WAIT);
      await other.close();
    });
  });

  test('a live notification is added without a skeleton and the list stays', { tag: '@AC-11' }, async ({ page }) => {
    const s = await setup('r14ac11');
    await enter(page, s.b1, s.org);
    await page.getByTestId('bell').click();
    const panel = page.getByTestId('bell-panel');
    await expect(panel.getByTestId('notification-INVITED')).toBeVisible(WAIT); // from joining the organisation
    // Record whether a skeleton ever appears in the panel from here on.
    await page.evaluate(() => {
      (window as any).__skeletonSeen = false;
      new MutationObserver(() => {
        if (document.querySelector('[data-testid="bell-panel"] [data-testid="notify-loading"]')) (window as any).__skeletonSeen = true;
      }).observe(document.body, { childList: true, subtree: true });
    });
    await openTask(s, s.a1.orgToken, [s.b1.id], { title: 'Live without skeleton' });
    await expect(panel.getByTestId('notification-TICKET_STEP').filter({ hasText: 'Live without skeleton' })).toBeVisible(WAIT);
    await expect(panel.getByTestId('notification-INVITED')).toBeVisible();
    expect(await page.evaluate(() => (window as any).__skeletonSeen)).toBe(false);
  });
});
