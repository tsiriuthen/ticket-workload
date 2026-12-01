# Design: REQ-014 loading states

Choices marked **(proposal)** are not dictated by the requirement. The tech lead accepts or changes them at G2, and the SA answers the questions at the end. See [proposal.md](proposal.md) for why, and [specs/loading-states/spec.md](specs/loading-states/spec.md) for the behaviour.

**G2 review, 2026-12-01:** approved as proposed. The tech lead accepted T1–T6 and the SA accepted S1–S4 as proposed (see the end of this file).

## Context
- **Web only.** The API, tables, row-level security and events do not change. No module boundary is touched, and no migration is needed.
- **What the pages do today (web v1.0.0):**
  - Each page loads in `ngOnInit` or a private `reload()` with `firstValueFrom(http.get(...))`.
  - Data sits in a signal that is `null` (or an empty list) until it arrives.
  - No page catches a failed load. The promise rejects, the part stays blank, and nothing can be retried.
  - Some pages load several things one after another. Members loads the members, then the OrgChart, then the invitations. Project detail loads the project, then its workload.
- **Bell:**
  - `core/notifications.service.ts` loads the list on start, on every live `event: notification`, and on reconnect.
  - Each of these is a full `GET /api/notifications` that replaces `items`.
  - Errors are swallowed on purpose ("the bell stays as it was").
  - The list starts as `[]`, so today the bell cannot tell "not loaded yet" from "no notifications".

## Goals / Non-Goals
**Goals:**
- one shared way for every part in BR-1 and BR-2 to be loading, data, empty or failed, so new pages get it by default
- live updates (BR-13) never pass through the loading state

**Non-Goals:**
- **Loading speed:** loading faster, caching, or keeping old data on screen while reloading. BR-12 asks for the skeleton on reload.
- **Mutations:** changing how actions report their own errors. Save buttons and dialogs keep their current error messages; this change is about loading data.

## Decisions

### T1 (proposal): a small load-state helper in `web/src/app/core/loadable.ts`
- **What it is:** a function returning signals:
  - `state`: `'loading' | 'ready' | 'failed'`
  - `value`
  - `load(fn)`: sets `loading`, runs `fn`, then sets `ready` or `failed`
  - `retry()`: runs the last `fn` again
- **Empty is decided by the part:** "empty" is still decided by each part from its data, because each part already has its own empty message (BR-10).
- **One state per part:** a part that needs several requests (Members, Usage status, choose organisation, the new Task dialog lists) loads them under one `load`. Any failure makes the whole part `failed`, and Try again reloads all of it. Project detail is two parts: details and history, and its Task table (BR-1), which keeps its own header and skeleton rows.
- **Stale answers:** a newer `load` drops the answer of an older one. The overload warning already does this with a counter.
- **Alternatives:**
  - *An HTTP interceptor with a global loading flag.* Rejected: it cannot tell which part is loading. It would also show a skeleton for mutations and for the bell's live reloads.
  - *Angular `resource()` / `httpResource`.* Rejected for now: it is still marked experimental in Angular 20, and it would mean rewriting every page's loading at once.

### T2 (proposal): one skeleton component plus a table-row variant
- **`app-skeleton` component:**
  - renders PrimeNG `p-skeleton` blocks, already in `primeng` 20, so no new dependency
  - the wrapper has `role="status"` and `aria-busy="true"`
  - visually hidden text from `messages.ts`: `loading.label` = "กำลังโหลด" / "Loading" (BR-7)
  - the blocks are `aria-hidden`, and there is no visible text (BR-3)
- **Tables:**
  - the real `p-table` header stays rendered
  - while loading, the body template renders skeleton rows: one `p-skeleton` per column, with the column count taken from the header
- **Other parts:** the page keeps its title and its frame (cards, panels, dialog), and blocks shaped like the content fill the body.
- **Alternative:** our own CSS shimmer. Rejected: `p-skeleton` already follows the PrimeNG theme tokens and animation, and respects `prefers-reduced-motion`.

### T3 (proposal): fill the visible height (BR-4)
- **Tables:**
  - the row count is the visible height below the header divided by the row height, rounded up
  - it is measured when the skeleton first renders and again on window resize
- **Smaller parts:** the skeleton container takes the part's full height (the bell panel, the dialog list area, the warning slot) with CSS `min-height`, so no count is needed.
- **No delay:** the skeleton renders in the same change detection as the request starts (BR-5).

### T4 (proposal): a failure block, `app-load-failed`
- **What it shows:** "โหลดข้อมูลไม่สำเร็จ" / "Could not load the data" and a button "ลองใหม่" / "Try again". The keys are `loading.failed` and `loading.retry`.
- **Retry:** the button calls `retry()`, which shows the skeleton again first (BR-11).
- **Where it shows:** in the place of the part's body, keeping the frame. For a table, it shows in place of the body rows, and the header stays.
- **Expired session:** a 401 still logs out through the existing interceptor. It never shows the failure block.

### T5 (proposal): the bell keeps live updates out of the loading state (BR-13)
- **First load:** `NotificationsService` gets a load state for the first load only. The panel shows the skeleton until the first list arrives, and the failure block if that first load fails.
- **No skeleton for live updates:**
  - a live `event: notification`
  - a reconnect catch-up
  - "load more"

  These merge into `items` without touching the load state, so the list stays and the new item appears (AC-11). Their failures stay silent, as today. See S1 and S2.
- **Today's behaviour:** a live event refetches page one and replaces the list. That replace keeps already-loaded older pages out, so it becomes a merge by id.

### T6 (proposal): styles and test hooks
- **Styles:** a new `web/src/styles/loading.css`, imported after `components.css`. It holds the skeleton row height, the hidden label and the failure block, using tokens from `tokens.css` (CLAUDE.md section 4).
- **`data-testid` hooks:**
  - `<part>-loading` on each skeleton, for example `todo-loading`, `members-loading`, `notify-loading`
  - `<part>-load-failed` and `<part>-retry` on each failure block
  - the existing ids (`todo-table`, `todo-empty`, `projects-empty`, and so on) keep their meaning

## Parts and their loads (from web v1.0.0)
| Part (REQ-014) | Component | Loads |
| --- | --- | --- |
| Todo, Follow up | `task-list` | `/api/me/todo`, `/api/me/follow-up` |
| Dashboard | `dashboard` | `/api/workload/team` |
| Members | `members` | `/api/members`, `/api/org-chart`, `/api/invitations` |
| Projects (both tabs) | `projects` | `/api/projects`, `/api/projects?archived=true` |
| Project detail: details and history | `project-detail` | `/api/projects/{id}` |
| Project detail: Task table (BR-1) | `project-detail` | `/api/workload/projects/{id}` |
| Choose organisation | `choose-organization` | memberships and invitations through `SessionService` |
| Create organisation | `create-organization` | `/api/packages` |
| Usage status | `trial-status` | `/api/subscription`, `/api/packages` |
| Organisation settings | `organization-settings` | `/api/organizations/{id}` |
| Member's page | `member-detail` | `/api/members`, `/api/workload/members/{id}` |
| OrgChart | `org-chart` | `/api/org-chart` |
| Task detail | `task-detail` | `/api/tasks/{id}` and related |
| Inactive notice | `inactive` | `/api/me/membership` |
| Bell list | `notification-bell` + `NotificationsService` | `/api/notifications` (first load only, T5) |
| New Task dialog lists | `new-task-dialog` | `/api/members`, `/api/projects` |
| Overload warning | `overload-warning` | `/api/workload/people` |

Loads found that the BR-2 list does not name are covered by question S3.

## Risks / Trade-offs
- **[Risk] Existing e2e tests:** a test may read a table right after an action, and the table now passes through the skeleton on reload (BR-12).
  - **Mitigation:** Playwright locators wait for the row to appear, and the table and test ids stay the same. Any test that breaks gets a wait on the reloaded row. Its assertions do not change (CLAUDE.md, Tester role).
- **[Risk] Flicker on very fast loads:** BR-5 says show at once, with no delay, so a fast load shows the skeleton for a moment.
  - **Mitigation:** none needed. It is what the client chose (R31-Q3 ก).
- **[Risk] The overload warning:** it shows a skeleton every time the assignees change, even when the answer is "no warning".
  - **Mitigation:** the skeleton keeps the height of one warning line, so the dialog does not jump much. This is what BR-2 and BR-4 ask for.
- **[Trade-off] One failure state per part:** a part with several requests (T1) cannot show half its data. It is simpler, and matches "the part failed, try again".

## Migration Plan
- **Release:** web only. Deploying the new web build is enough, and rolling back is the previous build.
- **Data and API:** no API or data change.

## Questions for the SA
| # | Question | Proposal |
| --- | --- | --- |
| S1 | The bell reloads its list after a reconnect, to catch up on notifications missed while offline. Is that a reload (show the skeleton, BR-12) or a live update (no skeleton, BR-13)? | A live update: no skeleton. The user did not ask for it. |
| S2 | "Load more" (older notifications at the bottom of the bell) is a load the user asks for, but it adds to a list already shown. Skeleton for the whole panel, a skeleton row at the bottom, or none? | A skeleton row at the bottom, under the items already shown. The list stays (as in BR-13), and the user still sees that loading is happening (BR-3). |
| S3 | These loads are not named in BR-2, but BR-2 says "every part that loads data": the no-organisation page (invitations), the people lists in the transfer, reassign and add-helper dialogs on Task detail, the people list in Project detail's positions dialog, and an old revision on Task detail. Do they follow the same rules? | Yes, all of them, by "every part" and "new screens follow the same rule". |
| S4 | When a live update fails (the bell refetch after an event), should the user see the failure message? | No. The existing list stays, as today, and the next event or reconnect tries again. Only the first load shows the failure block. |

## Decisions at G2 review (2026-12-01)
Answered by Tarathep Siriuthen (SA, Tech lead) in the session chat on 2026-12-01 and recorded here by Claude.

| # | Question | Decision |
| --- | --- | --- |
| T1–T6 | Technical proposals in this file | All accepted as proposed |
| S1 | Bell reload after reconnect | As proposed: a live update, no skeleton |
| S2 | "Show more" in the bell | As proposed: one skeleton row under the list; the list stays |
| S3 | Loads not named in BR-2 | As proposed: all of them follow the same rules |
| S4 | A failed live refetch | As proposed: no message; the list stays; only the first load shows the failure block |
