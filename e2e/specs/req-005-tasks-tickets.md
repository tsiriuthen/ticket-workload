# Test plan: REQ-005 Tasks and Tickets

- **Source:**
  - requirement: [REQ-005](../../requirements/REQ-005-tasks-tickets/requirement.md) v4, signed
  - spec change: [`req-005-tasks-tickets`](../../openspec/changes/archive/2026-11-24-req-005-tasks-tickets/proposal.md), approved
- **Suite:** `e2e/tests/req-005-tasks-tickets.spec.ts`. Every test is tagged `@REQ-005 @AC-n`.
- **Run:** the tests are **written now and run at the final verification before release** (CLAUDE.md G4):

  ```powershell
  npx playwright test --grep @REQ-005
  ```

- **REQ-005 v5 (from REQ-006):** after approval a Ticket waits to start; AC-10, AC-11, AC-13 and AC-14 expect "รอเริ่มงาน", and AC-21 presses Start first
- **Data:** each test builds its own data through the API, with a run id in emails and names:
  - an organisation with code ABC and an active project
  - two top-level teams: A (head `ha`, member `a1`) and B (head `hb`, members `b1`, `b2`)
  - Ticket steps that are not under test are also done through the API, so each test goes straight to the step it proves
- **Expected texts** come from `web/src/app/core/messages.ts`.
- **Screen ids:**
  - Tickets are found by assignee: `ticket-<userId>`, `act-<ACTION>-<userId>`
  - list rows are found by Ticket: `row-<ticketId>`

| AC | Scenario (spec) | Steps | Expected | Notes |
| --- | --- | --- | --- | --- |
| AC-1 | An employee opens a Task for two assignees | `a1` opens Todo, New task, picks the project, title, details, `b1` and `b2`, no due date | Task page: priority "ปกติ", two Tickets "รอประเมิน", Requester `a1` | UI |
| AC-2 | Title and details are required | New task, empty title and details, submit | "กรุณากรอกช่องนี้" under both | UI |
| AC-3 | The due date must be in the future | API create with a due date one hour ago; then five hours ahead | 400 `IN_PAST`; 201 and the Task shows the due date | API + UI |
| AC-4 | A project on hold or closed refuses new Tasks | API create in an on-hold and a closed project; project page of the on-hold one | 409 `PROJECT_NOT_OPEN_FOR_TASKS` twice; no "เปิด Task" button | API + UI |
| AC-5 | Requester or an inactive member cannot be an assignee | API create with self; with a member made inactive | `ASSIGNEE_IS_REQUESTER`, `ASSIGNEE_NOT_ACTIVE`; the dialog does not list the Requester | API + UI |
| AC-6 | Editing before anyone estimates, and not after | `a1` edits the title on the Task page; `b1` estimates (API); reload | Title changed and "แก้ Task" in history; then no Edit button | UI |
| AC-7 | An estimate accepts the work; invalid ones are refused | `b1` estimates 0 h 70 min, then 12 h 30 min | Error text; then "รอ Requester อนุมัติเวลา" and "12 ชม. 30 นาที" | UI (1.5 h and 0 h 0 min by API) |
| AC-8 | Rejecting needs a reason | `b1` Reject with an empty reason, then with a reason; `a1` opens the Task | "กรุณาใส่เหตุผล"; "ปฏิเสธ" and the reason shown to `a1` | UI |
| AC-9 | Declined time goes on Hold and comes back | `a1` declines the time; `b1` estimates 8 h | "Hold"; then "รอ Requester อนุมัติเวลา" | UI |
| AC-10 | Only the assignee's head approves | Ticket waits for the head (API); `ha` opens the Task URL; `hb` approves | `ha` sees the not-found message; `hb` gets "รอเริ่มงาน" (v5) | UI |
| AC-11 | A direct head as Requester skips the head step | `hb` opens a Task for `b1`; `b1` estimates (API); `hb` approves the time | "รอเริ่มงาน" (v5) at once; history shows the skipped step | UI |
| AC-12 | A head further up does not skip the direct head | Sales (Somchai) > Sales North (Somying) with `n1`; Somchai opens for `n1` and approves the time | "รอหัวหน้าอนุมัติ"; Approve only for Somying | UI |
| AC-13 | The first executive decides | `hb` (top-level head) is assignee; two executives; `e1` approves in the UI; `e2` declines by API | "รอเริ่มงาน" (v5); `e2` gets 409 | UI + API |
| AC-14 | After a move the new head approves | Ticket waits for the head; `b1` moved to team C (API); `hb` and `hc` open Todo | Not in `hb`'s Todo; `hc` approves from the Task page | UI |
| AC-15 | Sent back, then resent with a new estimate | `hb` declines with a reason; `a1` Edit and resend with new details | "ตีกลับ" and the reason; then "รอประเมิน" with no estimate | UI |
| AC-16 | A rejected Ticket goes to a new assignee | `b1` rejects (API); `a1` Change assignee to `b2` | Ticket of `b2` "รอประเมิน" | UI |
| AC-17 | Cancelling at any step | One Ticket in progress (API); `a1` Cancel Ticket, confirm | "ยกเลิก" and "ยกเลิก" in history | UI |
| AC-18 | The Task status follows its three Tickets | Three assignees; move Tickets by API; reload between steps | "รอดำเนินการ", "รออนุมัติ", "กำลังทำ", "ยกเลิก" | UI |
| AC-19 | Closing warns first, then cancels open Tickets | Project with one open Task; admin presses Close | Warning with "1 ใบ"; confirm; Task shows "ยกเลิก" and "ยกเลิกเพราะปิดโปรเจกต์" | UI (waits for the event, up to a few seconds) |
| AC-20 | Another organisation cannot read a Task | Organisation B calls GET and cancel on A's Task | 404 both | API (RLS also proved by DB tests) |
| AC-21 | Resending with an edit makes a new revision | `b1` in progress, `b2` rejected (API); `a1` resends with new details; `b1` opens the Task | Revision 2; `b1` sees "Task มี Revision ใหม่กว่าที่ประเมินไว้"; "ดู Revision 1" shows the old details | UI |
| AC-22 | A Ticket moves between Todo and Follow up | Steps by API; each person opens Todo and Follow up | Matches the table in the spec scenario at each step | UI |
| AC-23 | Rejected and sent back in the Requester's Todo; Hold in the assignee's | Steps by API | Rows in the right Todo | UI |
| AC-24 | Others cannot open the Task; a replaced assignee only reads | Another employee and the admin open the URL; `b1` replaced by `b2` | Not-found message for both; `b1` sees the Task with no buttons | UI |
