# Test plan: REQ-014 loading states

- **Source:**
  - requirement: [REQ-014](../../requirements/REQ-014-loading-states/requirement.md) v3, signed
  - spec change: [`req-014-loading-states`](../../openspec/changes/archive/2026-12-02-req-014-loading-states/proposal.md), approved
- **Suite:** `e2e/tests/req-014-loading-states.spec.ts`. Every test is tagged `@REQ-014 @AC-n`.
- **Run:** the tests are **written now and run at the final verification before release** (CLAUDE.md G4):

  ```powershell
  npx playwright test --grep @REQ-014
  ```

- **Data:** the REQ-005 fixture (`e2e/tests/helpers/tasks.ts`). `a1` opens one Task for `b1`, so `b1` has work in Todo and `b2` has none.
- **Holding a load:**
  - `hold()` keeps every matching GET waiting with `page.route` until the test releases it, so the loading state stays on screen while it is checked
  - `failOnceThenHold()` aborts the first request and holds the next one (AC-7)
  - the skeleton has no text of its own, so a table body holding only "กำลังโหลด", the screen-reader label, proves BR-3
- **Filling the view (BR-4):** the last skeleton row or line must end within one row (48 px) of the bottom of the viewport.
- **Language:** English is set with the stored choice (`localStorage` `tw.lang`) and a reload, then set back to Thai.
- **Unit tests** in `web/src/app/core/` cover the state machine and the live merge without a browser:
  - `loadable.test.ts`: loading → ready, failure and retry, reload, stale answers, 401
  - `notifications-merge.test.ts`: the live merge

| AC | Scenario (spec) | Steps | Expected | Notes |
| --- | --- | --- | --- | --- |
| AC-1 | Skeleton while loading › frame and skeleton at once | `b2` opens Todo with `/api/me/todo` held | `todo-loading` and the real column headers show. No `todo-empty`. The body holds only the screen-reader label, and the rows reach the bottom of the view | UI |
| AC-2 | Result after loading › data replaces the skeleton | `b1` opens Todo held, then released | The Task title shows in `todo-table`, with no skeleton rows left | UI |
| AC-3 | Result after loading › empty message | `b2` opens Todo held, then released | "ไม่มีงานที่รอคุณ" shows and the skeleton is gone | UI |
| AC-4 | Parts › each table | admin opens each table with its load held: Todo, Follow up, Dashboard, Members, Projects (both tabs), the project's Task table | Each shows `<part>-loading` under its real header, no other text, filling the view. After release the skeleton goes | UI, one step per table |
| AC-5 | Skeleton while loading › Projects never flash empty | admin opens Projects with `/api/projects*` held | No "ยังไม่มีโปรเจกต์" and no `projects-empty` while loading or after | UI |
| AC-6 | Loading is announced | `b1` opens Todo held, in Thai, then in English | The `role="status"` element reads "กำลังโหลด", then "Loading" | UI |
| AC-7 | Load failure and retry | Todo's first load fails; the retry is held, then released; then the same in English | "โหลดข้อมูลไม่สำเร็จ" and "ลองใหม่". Try again shows the skeleton, then the Task. In English: "Could not load the data", "Try again" | UI |
| AC-8 | Reload after an action | admin opens `b1` from the Members table, checks executive and saves with `/api/members` held; goes back to Members, held again | The member page shows `member-loading`, then the saved notice. The Members table shows `members-loading`, then `b1` with the executive role | UI. The role is changed on the member's page, opened from the Members table (REQ-007 design T3) |
| AC-9 | Small screens | `b1` opens Todo at 390 × 844 with the load held | Header and skeleton rows reaching the bottom, with no empty message | UI |
| AC-10 | Parts › every other part | admin opens each page with its load held: choose organisation, create organisation, usage status, settings, member page, OrgChart, project detail, Task detail. Then the bell panel, the new Task dialog lists and the overload warning. Finally inactive `b2` opens the inactive notice | Each shows its skeleton, read as "กำลังโหลด"; full pages reach the bottom of the view. No `chart-empty` or `bell-empty` while loading. Each skeleton goes after release | UI, one step per part |
| AC-11 | Live updates | `b1` opens the bell, which shows the invitation from joining; `a1` opens a Task for `b1` | The new item appears in the open panel. The invitation item stays. A watcher on the page never sees `notify-loading` | UI |
