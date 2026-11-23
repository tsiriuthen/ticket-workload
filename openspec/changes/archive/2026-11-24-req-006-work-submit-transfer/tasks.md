# Tasks: req-006-work-submit-transfer

Do not start before `proposal.md` has `Approved-by:` filled in (G2).

## 1. api/
- [x] 1.1 Migration:
  - new enum values (TicketStatus, TaskHistoryAction, TaskParticipantRole)
  - the new Ticket and Task columns
  - replace the live-Ticket index (T2)
  - set `startedAt` on Tickets already in progress (T2)
- [x] 1.2 `organizations/contracts.ts`: `sameTeam`
- [x] 1.3 `tasks/domain`:
  - wider `transition`, `afterTransfer`, `taskStatus` with Mark as Done, `isLive`, `turnOf` and `listFor` for the new steps
  - solution and note validation
  - unit tests tagged `[REQ-006][AC-n]` and the changed `[REQ-005][AC-n]`
- [x] 1.4 Routes:
  - start, submit, accept, return, restart
  - transfer request, accept, decline, cancel
  - add Tickets, Mark as Done
  - approval now leads to waiting to start
  - history, participants (`TRANSFER_TARGET`, `FORMER_ASSIGNEE`), `task.ticket-changed.v1` (T3)
- [x] 1.5 Todo row for Tasks to mark done (T4); Follow up for transfers
- [x] 1.6 Project-close subscriber and open count: live Tickets only; open Task means not marked done and not cancelled
- [x] 1.7 Database tests:
  - REQ-006 AC-1 to AC-18
  - REQ-005 DB tests updated for waiting to start
  - accept and cancel at once; accept transfer and cancel transfer at once; Mark as Done racing an added Ticket
- [x] 1.8 Architecture test passes; CI green on `develop`, run 45280674039, merged without a pull request at the user request (G3)

## 2. web/
- [x] 2.1 Ticket card:
  - start and finish times, elapsed time, solution, note
  - buttons and dialogs for start, submit, accept, return, restart, transfer and its answers
- [x] 2.2 Task header: Add assignees and Mark as Done; status "all work done"
- [x] 2.3 Todo: Mark as Done rows; Thai and English text for every new status, action, history entry and error

## 3. e2e (written per AC, run at final verification: CLAUDE.md G4)
- [x] 3.1 Test plan `e2e/specs/req-006-work-submit-transfer.md` mapping AC-1 to AC-18
- [x] 3.2 `e2e/tests/req-006-work-submit-transfer.spec.ts`, one test per AC tagged `@REQ-006 @AC-n`
- [x] 3.3 Update `req-005-tasks-tickets.spec.ts` for waiting to start (AC-10, AC-11, AC-13, AC-14, AC-17, AC-18, AC-21, AC-22)
- [x] 3.4 Add the REQ-006 section and the REQ-005 v5 rows to `docs/traceability.md`
