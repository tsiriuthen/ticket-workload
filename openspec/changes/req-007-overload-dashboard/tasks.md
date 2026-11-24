# Tasks: req-007-overload-dashboard

Do not start before `proposal.md` has `Approved-by:` filled in (G2).

## 1. api/
- [x] 1.1 `organizations/contracts.ts`: `workloadPeople`, `visibleMembers`
- [x] 1.2 `tasks/domain/workload.ts`: `COUNTED`, `workloadOf`, `overEstimate`, with unit tests tagged `[REQ-007][AC-n]` (AC-1, AC-2, AC-8, AC-12)
- [x] 1.3 `tasks/workload.routes.ts`:
  - `GET /workload/people`, `/workload/team`, `/workload/members/{userId}`, `/workload/projects/{projectId}`
  - Task titles only for Tasks the viewer can open (S1)
- [x] 1.4 Task details: an `overEstimate` flag on each Ticket
- [x] 1.5 Database tests: REQ-007 AC-1 to AC-13 that the API can show (AC-9 through `/workload/people`), and isolation
- [x] 1.6 Architecture test passes; CI green on `develop`, run 45365877459, merged without a pull request at the user request (G3)

## 2. web/
- [x] 2.1 Dashboard page and sidebar item
- [x] 2.2 Member page `/members/:userId` with the editing moved from the members dialog; the members list links to it
- [x] 2.3 Project page: Workload section
- [x] 2.4 Warnings in the New task, Add assignees, Change assignee and Transfer dialogs; over-estimate tag on Tickets
- [x] 2.5 Thai and English text; `src/styles/workload.css`; templates in `.html` files

## 3. e2e (written per AC, run at final verification: CLAUDE.md G4)
- [x] 3.1 Test plan `e2e/specs/req-007-overload-dashboard.md` mapping AC-1 to AC-13
- [x] 3.2 `e2e/tests/req-007-overload-dashboard.spec.ts`, one test per AC tagged `@REQ-007 @AC-n`
- [x] 3.3 Update the REQ-002 and REQ-003 tests that used the member edit dialog
- [x] 3.4 Add the REQ-007 section to `docs/traceability.md`
