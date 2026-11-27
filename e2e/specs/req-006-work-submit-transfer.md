# Test plan: REQ-006 start work, submit, recheck, done, transfer, more Tickets and Mark as Done

- **Source:**
  - requirement: [REQ-006](../../requirements/REQ-006-work-submit-transfer/requirement.md) v4, signed with [REQ-005 v5](../../requirements/REQ-005-tasks-tickets/requirement.md)
  - spec change: [`req-006-work-submit-transfer`](../../openspec/changes/archive/2026-11-24-req-006-work-submit-transfer/proposal.md), approved
- **Suite:** `e2e/tests/req-006-work-submit-transfer.spec.ts`. Every test is tagged `@REQ-006 @AC-n`.
- **Run:** the tests are **written now and run at the final verification before release** (CLAUDE.md G4):

  ```powershell
  npx playwright test --grep @REQ-006
  ```

- **Data:** the same fixture as REQ-005:
  - an organisation with code ABC and an active project
  - team A (head `ha`, member `a1`) and team B (head `hb`, members `b1`, `b2`)
  - `a1` is the Requester unless stated
  - steps not under test go through the API
- **Expected texts** come from `web/src/app/core/messages.ts`.
- **Screen ids:**
  - Tickets: `ticket-status-<userId>`, `act-<ACTION>-<userId>`
  - dialogs: `step-solution`, `step-note`, `step-transfer-to`, `step-submit`

| AC | Scenario (spec) | Steps | Expected | Notes |
| --- | --- | --- | --- | --- |
| AC-1 | The assignee starts an approved Ticket | `hb` approves (API); `b1` presses Start | "รอเริ่มงาน", then "กำลังทำ" and a start time | UI |
| AC-2 | A direct head as Requester: waiting to start at once | `hb` opens for `b1`; `b1` estimates (API); `hb` approves the time | "รอเริ่มงาน" | UI |
| AC-3 | A solution is required, at most 500 characters | `b1` Submit with an empty solution; 501 characters by API; then a solution | "กรุณาใส่ Solution"; 400; "ส่งงาน" and `a1` sees the solution | UI + API |
| AC-4 | Accepting makes the Ticket done with its times | `a1` presses Accept | "Done", start, finish and elapsed shown | UI |
| AC-5 | Returning needs a note | `a1` Return with no note, then with "Totals still wrong"; `b1` opens | "กรุณาใส่ Note ว่าทำไมไม่ผ่าน"; "Recheck" and the note for `b1` | UI |
| AC-6 | Restart after Recheck, more than once | three rounds of submit, return (API) and Restart (UI) | "กำลังทำ" each time; the history has four starts | UI + API |
| AC-7 | A done Ticket stays done; a new Ticket for the same person | Ticket done (API); `a1` opens; Add assignees `b1` | No buttons on the done Ticket; a second Ticket for `b1` "รอประเมิน" | UI |
| AC-8 | A transfer to a teammate is accepted | `b1` Transfer to `b2`; `b2` Accept transfer, then Start | "รอรับโอน"; then `b2`'s Ticket "รอเริ่มงาน" with the same estimate; `b1` has no buttons; start time recorded | UI |
| AC-9 | Waiting for estimate and Recheck keep their step | transfers by API from both steps; `b2` opens | "รอประเมิน"; "Recheck" with the note | UI |
| AC-10 | A transfer is declined or cancelled | `b2` Decline transfer; `b1` asks again and Cancel transfer | Back to "กำลังทำ" with `b1` both times | UI |
| AC-11 | Only the same team, not the head, not without a team | API transfer to `ha` and `hb`; a member without a team | `TRANSFER_NOT_SAME_TEAM` twice; `TRANSFER_NO_TEAM`; the dialog lists only `b2` | API + UI |
| AC-12 | Only some steps can be transferred | Transfer button by step | No Transfer button when waiting for the Requester or submitted; shown when waiting for estimate, waiting to start, Recheck | UI |
| AC-13 | Adding Tickets; not to a done Task or in a project on hold | `a1` Add assignees `b2`; a marked-done Task; a project on hold | New Ticket "รอประเมิน"; no Add assignees button for the other two | UI |
| AC-14 | Task status and Mark as Done | three Tickets moved by API; `a1` presses Mark as Done | "กำลังทำ" with done, submitted and Recheck; "งานเสร็จหมด"; then "เสร็จ"; `b1` sees no Mark as Done | UI |
| AC-15 | Cancelling the new steps | Tickets waiting to start, submitted, Recheck, waiting for transfer (API); `a1` cancels each | "ยกเลิก" each | UI |
| AC-16 | Todo and Follow up through the work steps | steps by API; `a1` and `b1` open Todo and Follow up | Rows in the right lists; the Mark as Done row in `a1`'s Todo at the end | UI |
| AC-17 | History of the work steps | Ticket through every step (API); open the Task | History lines with the solution and the note | UI |
| AC-18 | Closing a project leaves done Tickets done | one done, one in progress; admin closes and confirms | done stays "Done", the other becomes "ยกเลิก" (polls for the event) | UI + API |
