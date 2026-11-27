# Tasks: req-005-tasks-tickets

Do not start before `proposal.md` has `Approved-by:` filled in (G2).

## 1. api/
- [x] 1.1 Migration (additive): `Task`, `TaskRevision`, `Ticket`, `TaskParticipant`, `TaskHistory` with RLS on `organizationId`, the partial unique index on live Tickets and the CHECKs in design.md
- [x] 1.2 `organizations/contracts.ts`: `headOfMember`, `canApproveFor`, `headsOf` on top of `headOf`
- [x] 1.3 `projects/contracts.ts`: `projectForTasks`; emit `project.status-changed.v1` from the status route
- [x] 1.4 `tasks/domain`: `transition`, `isDirectHead`, `taskStatus`, `canEditTask`, `todoRole`, `followsUp`, `validDue`, estimate and field validation, with unit tests tagged `[REQ-005][AC-n]` (AC-3, AC-6, AC-7, AC-9, AC-11, AC-12, AC-15, AC-16, AC-18, AC-22, AC-23)
- [x] 1.5 `tasks` routes in design.md: compare-and-set Ticket steps, Task row lock for edits and resends, history, participants, `task.ticket-cancelled.v1`
- [x] 1.6 `GET /me/todo`, `GET /me/follow-up`, `GET /tasks/open-count`
- [x] 1.7 Subscriber for `project.status-changed.v1` that cancels open Tickets on close (idempotent), and the `PROJECT_CLOSED` guard on Ticket steps
- [x] 1.8 Database tests:
  - REQ-005 AC-1 to AC-24
  - RLS (AC-20)
  - two executives deciding at once (AC-13)
  - an edit racing an estimate, and two resends at once (distinct revisions)
  - a Ticket step after Close and before the close event lands (`PROJECT_CLOSED`)
- [x] 1.9 Architecture test: `tasks` reaches `organizations` and `projects` only through `contracts.ts` (the existing generic test covers it and passes); CI green on develop, run 45255146532, merged without a pull request at the user request (G3)

## 2. web/
- [x] 2.1 Sidebar items Todo and Follow up; Todo as the landing page (T7); both lists with the columns in design.md
- [x] 2.2 New task dialog from project details and from Todo (project picker, member multi-select, priority, due date and time)
- [x] 2.3 Task details page:
  - status, revision and the newer-revision notice
  - Tickets with action buttons by role
  - estimate, reject, resend and reassign dialogs
  - history and old revisions
- [x] 2.4 Project details: close warning with the open Task count
- [x] 2.5 Thai and English text for all screens, statuses and errors; `src/styles/tasks.css`; templates in `.html` files

## 3. e2e (written per AC, run at final verification: CLAUDE.md G4)
- [x] 3.1 Test plan `e2e/specs/req-005-tasks-tickets.md` mapping AC-1 to AC-24 to tests
- [x] 3.2 `e2e/tests/req-005-tasks-tickets.spec.ts`, one test per AC tagged `@REQ-005 @AC-n`; API helpers for teams, Tasks and Ticket steps
- [x] 3.3 Add the REQ-005 section to `docs/traceability.md`
