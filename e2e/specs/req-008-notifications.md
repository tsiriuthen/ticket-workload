# Test plan: REQ-008 web notifications

- **Source:**
  - requirement: [REQ-008](../../requirements/REQ-008-notifications/requirement.md) v3, signed
  - spec change: [`req-008-notifications`](../../openspec/changes/archive/2026-11-24-req-008-notifications/proposal.md), approved
- **Suite:** `e2e/tests/req-008-notifications.spec.ts`. Every test is tagged `@REQ-008 @AC-n`.
- **Run:** the tests are **written now and run at the final verification before release** (CLAUDE.md G4):

  ```powershell
  npx playwright test --grep @REQ-008
  ```

- **Data:** the REQ-005 fixture (`e2e/tests/helpers/tasks.ts`):
  - team A: head `ha`, member `a1`
  - team B: head `hb`, members `b1`, `b2`
  - each Task gets a title of its own, so its notifications can be told apart
- **Waiting:** event handlers write notifications after the business step, so the checks retry for up to 15 seconds.
- **Clock:** e2e cannot move time. These parts are proved by the DB tests in `api/src/db-tests/req-008.db-test.ts`, which run the job at chosen times or write old rows:
  - the 08:00 reminder of AC-14
  - the 31-day limit of AC-15
- **Slow test:** AC-14 waits up to 2 minutes for the real due-date job, which runs every minute.

| AC | Scenario (spec) | Steps | Expected | Notes |
| --- | --- | --- | --- | --- |
| AC-1 | Bell › new notification opens the Task | `a1` opens a Task for `b1`; `b1` logs in and opens the bell | One "Assign งาน" item for the Task; a click opens `/tasks/{id}` | UI |
| AC-2 | Ticket steps › estimate and time approval | `b1` estimates; then `a1` approves the time | `a1` sees "รอคุณอนุมัติเวลา"; `hb` sees "ในฐานะหัวหน้า" | UI, two browsers |
| AC-3 | Ticket steps › submit and Recheck | `b1` submits; `a1` returns it | `a1` sees "ส่งงาน"; `b1` sees "Recheck" | UI, two browsers |
| AC-4 | Ticket steps › transfer request | `b1` asks `b2` to take the Ticket | `b2` sees "ขอโอนงาน" | UI |
| AC-5 | Cancelled Tickets | `a1` cancels one Ticket; admin closes another project with an open Ticket | `b1` sees both, the second saying "ปิดโปรเจกต์" | UI |
| AC-6 | The actor is not told | `hb` opens a Task for `b1`; `b1` estimates; `hb` presses Approve time | `hb` has only the estimate item; nothing "ในฐานะหัวหน้า" | UI |
| AC-7 | Read all | three Tasks for `b1`; `b1` presses Read all | The count is gone, also after a reload | UI |
| AC-8 | Organisations › only the chosen one | `b1` of A joins B and gets work in B | Not in A's bell; in B's bell after switching | UI |
| AC-9 | Reminding › assignee, once a day | `a1` reminds `b1`; tries again by API; `b2`'s Ticket is in progress | Button turns off with the next time; 409 `REMIND_TOO_SOON`; no Remind for `b2`; `b1` sees "ทวงให้ประเมินเวลา" | UI + API |
| AC-10 | Reminding › the head | Ticket waits for head approval; `a1` presses "ทวงหัวหน้า" | `hb` sees "ทวงให้คุณอนุมัติ" | UI, two browsers |
| AC-11 | Live › without reloading | `b1` has the page open with no unread; `a1` opens a Task for `b1` | The count shows 1 without a reload | UI |
| AC-12 | Roles and positions | admin gives `b1` the executive role, sets and then removes `b1` as Project Manager | Three items: roles, "ตั้งคุณเป็น", "เอาคุณออกจาก" | UI |
| AC-13 | Organisations › invitations in every organisation | organisation B invites `b1` of A | `b1` sees the invitation while A is chosen | UI (with AC-8) |
| AC-14 | Due dates | Task due in 20 minutes; `b1` in progress, `b2` done | `b1` gets the 30-minute reminder; `b2` does not | UI, up to 2 min; 08:00 in the DB test |
| AC-15 | Keeping › delete | `b1` deletes a notification | Gone, also after a reload | UI; 31 days in the DB test |
