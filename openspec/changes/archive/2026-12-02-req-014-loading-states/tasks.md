# Tasks: req-014-loading-states

Do not start before `proposal.md` has `Approved-by:` filled in (G2). The tasks follow the SA proposals S1–S4 and the technical proposals T1–T6 in `design.md`. If G2 decides any of them differently, update this file first.

## 1. api/
- [x] 1.1 No API change. Confirm at the end that `git diff develop -- api/` is empty and the architecture test still passes in CI. Done 2026-12-02: the merge into `develop` (e822880) changes nothing under `api/`, and the api job passed in CI [run 46713734372](https://github.com/tsiriuthen/ticket-workload/actions/runs/46713734372)

## 2. web/ shared pieces
- [x] 2.1 `core/loadable.ts` (T1):
  - states `loading | ready | failed`
  - `load(fn)` and `retry()`
  - a newer load drops an older answer
  - a 401 is left to the interceptor

  Verify: unit tests in `core/loadable.test.ts`, run by `npm test` in `web/`, cover loading → ready, loading → failed, retry back to loading, and a stale answer being dropped. Tag them `[REQ-014][AC-2]`, `[AC-7]`, `[AC-8]`.
- [x] 2.2 `app-skeleton` component (T2, T3):
  - `p-skeleton` blocks with `aria-hidden`
  - wrapper with `role="status"`, `aria-busy="true"` and hidden text `loading.label`
  - a table-row mode that fills the visible height and re-measures on resize
  - a block mode with `min-height: 100%` for panels and dialogs

  Verify: `npm run build` in `web/`
- [x] 2.3 `app-load-failed` component (T4): `loading.failed` text and a `loading.retry` button that calls `retry()`. Verify: `npm run build`
- [x] 2.4 `messages.ts`: add these in both Thai and English. Verify: `npm run build`

  | Key | Thai | English |
  | --- | --- | --- |
  | `loading.label` | "กำลังโหลด" | "Loading" |
  | `loading.failed` | "โหลดข้อมูลไม่สำเร็จ" | "Could not load the data" |
  | `loading.retry` | "ลองใหม่" | "Try again" |
- [x] 2.5 `src/styles/loading.css`, imported after `components.css` in `src/styles.css`. It uses only semantic tokens and covers the skeleton row height, the hidden label, the failure block and small screens (BR-14). Verify: `npm run build`. The app has no dark mode (PrimeNG `darkModeSelector: false`), so only light applies

## 3. web/ tables (BR-1)
For each table:
- the header stays rendered
- the body shows skeleton rows while loading, and the failure block on error
- the empty message shows only when `ready` and there is no data
- every reload after an action goes through `load` (BR-12)

Test ids are `<part>-loading`, `<part>-load-failed`, `<part>-retry`. Verify each with `npm run build` and by hand with DevTools throttling (Slow 3G and Offline).
- [x] 3.1 `task-list` (Todo, Follow up): `todo-loading`, `follow-up-loading`
- [x] 3.2 `dashboard`: `dashboard-loading`
- [x] 3.3 `members`: the members, OrgChart and invitations load as one part, `members-loading`. The role change and the other actions reload through `load` (AC-8)
- [x] 3.4 `projects`: both tabs, and "ยังไม่มีโปรเจกต์" never shows while loading (AC-5). Test ids `projects-loading`, `projects-archive-loading`
- [x] 3.5 `project-detail`:
  - the Task table, `project-tasks-loading`
  - the details and history, `project-loading`

## 4. web/ other parts (BR-2, design S3)
Each part keeps its title and frame, shows a skeleton that fills its area, and shows the failure block on error. Verify each with `npm run build` and by hand with throttling.
- [x] 4.1 Pages:
  - `choose-organization`
  - `create-organization` (packages)
  - `trial-status`
  - `organization-settings`
  - `member-detail`
  - `org-chart`
  - `task-detail`
  - `inactive`
  - `no-organization` (S3)
- [x] 4.2 Dialog lists:
  - `new-task-dialog`: people and projects
  - Task detail: transfer, reassign and add-helper people lists, and the old revision view (S3)
  - Project detail: positions people list (S3)
  - Projects: owner list in the new-project dialog. BR-2 does not name it, so it follows S3 "all of them"
- [x] 4.3 `overload-warning`: a one-line skeleton slot while asking, `overload-loading`

## 5. web/ bell (BR-13, design T5)
- [x] 5.1 `NotificationsService`:
  - a load state for the first load only
  - live events and the reconnect catch-up (S1) merge into `items` by id without changing that state
  - their failures stay silent (S4)

  Verify: unit test in `core/notifications-merge.test.ts` for the merge by id. Keep the logic in a pure function so `npm test` can run it.
- [x] 5.2 `notification-bell`:
  - the panel shows the full-panel skeleton (`notify-loading`) and the failure block until the first list arrives
  - "ดูเพิ่ม" / "Show more" shows one skeleton row under the list while loading (S2)

  Verify: `npm run build`, then by hand with an event sent while the panel is open

## 6. e2e (written per AC, run at final verification: CLAUDE.md G4)
- [x] 6.1 Test plan `e2e/specs/req-014-loading-states.md` mapping AC-1 to AC-11 to tests
- [x] 6.2 `e2e/tests/req-014-loading-states.spec.ts`, one test per AC tagged `@REQ-014 @AC-n`:
  - responses held with `page.route` (AC-1, AC-4, AC-5, AC-6, AC-9, AC-10)
  - released (AC-2, AC-3)
  - aborted then allowed (AC-7)
  - a role change (AC-8)
  - a live notification with the panel open (AC-11)
  - AC-6 checks the `role="status"` element's text in both languages
  - AC-9 uses a phone-sized viewport
- [x] 6.3 Existing e2e tests: where a test reads a table right after an action, wait for the reloaded row. Locators may change, assertions may not (CLAUDE.md, Tester role). Reviewed: they already wait through Playwright locators and keep their test ids, so none changed. This is confirmed only when the suite runs
- [x] 6.4 Add the REQ-014 section to `docs/traceability.md` (AC → scenario → code → test)

## 7. Gate checks
- [x] 7.1 `openspec validate --all --strict` passes. `summary.th.md` is still in step with `specs/` and `design.md`
- [x] 7.2 CI is green on `develop` after merge: specs and API tests (G3). Done 2026-12-02: [run 46713734372](https://github.com/tsiriuthen/ticket-workload/actions/runs/46713734372) on e822880, specs and api both pass. CI has no web job today, so the web build (green locally) and web unit tests (14 pass locally) are not in CI
