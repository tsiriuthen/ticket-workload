# Test plan: REQ-007 workload, overload warnings, dashboards and the member page

- **Source:**
  - requirement: [REQ-007](../../requirements/REQ-007-overload-dashboard/requirement.md) v4, signed
  - spec change: [`req-007-overload-dashboard`](../../openspec/changes/archive/2026-11-24-req-007-overload-dashboard/proposal.md), approved
- **Suite:** `e2e/tests/req-007-overload-dashboard.spec.ts`. Every test is tagged `@REQ-007 @AC-n`.
- **Run:** the tests are **written now and run at the final verification before release** (CLAUDE.md G4):

  ```powershell
  npx playwright test --grep @REQ-007
  ```

- **Data:** the REQ-005 fixture (`e2e/tests/helpers/tasks.ts`):
  - team A: head `ha`, member `a1`
  - team B: head `hb`, members `b1`, `b2`
  - Tickets are taken to the step a test needs through the API, with `a1` as Requester
- **Slow tests:** AC-12 and AC-13 need a Ticket that runs past its estimate. They use an estimate of 1 minute and wait about 70 seconds, because e2e cannot change times in the database (the DB tests do that instead).
- **Other suites:** the REQ-002 and REQ-003 tests that used the members dialogs now go through the member page, with `backToMembers` in `helpers/api.ts`.

| AC | Scenario (spec) | Steps | Expected | Notes |
| --- | --- | --- | --- | --- |
| AC-1 | In progress and Recheck count; waiting to start does not | `b1`: in progress 16 h, Recheck 8 h, waiting to start 4 h; admin opens Dashboard | `b1` shows 3.0 days and "งานล้น" | UI |
| AC-2 | Submitted counts; done does not | `b2` 4 h/day: submitted 6 h, done 10 h | `b2` shows 1.5 days | UI |
| AC-3 | A head sees their team and the teams under it | sub-team "B North" under B with head `nh` and member `n1`; `hb` opens Dashboard | Rows for `hb`, `b1`, `b2`, `nh`, `n1`; none for `ha`, `a1` | UI |
| AC-4 | Executives and admins see everyone; an employee sees themself | admin, an executive and `b1` open Dashboard | Every member for the first two; only `b1` for `b1` | UI |
| AC-5 | Inactive members are not on the dashboard | a member made inactive (API); admin opens Dashboard | No row for them | UI |
| AC-6 | An admin edits on the member page | admin opens `b1` from Members, sets hours to 6, saves | Notice; the page shows 6 hours per day | UI |
| AC-7 | Another organisation is not on the dashboard | organisation B opens Dashboard; asks for A's member page by API | No rows of A; 404 | UI + API |
| AC-8 | Room, nearly overloaded and overloaded | `b1` 6 h, then 7 h, then 9 h in progress; reload Dashboard each time | "รับเพิ่มได้", "ใกล้ล้น", "งานล้น" | UI |
| AC-9 | Warned but not blocked | `b1` 9 h, `b2` 7 h; `a1` opens New task and chooses both | Warning lines for both with days of work; the Task is opened | UI |
| AC-10 | An employee sees a colleague's page without editing | `b2` opens `b1`'s page from Dashboard | Workload shown; no edit section | UI |
| AC-11 | People and Tasks of a project | `b1` in progress 5 h, `b2` waiting to start 2 h; open the project page | Both rows with hours in the project; Task counts by status | UI |
| AC-12 | A Ticket over its estimate | `b1` estimates 1 minute and starts; wait | "เกินเวลาประเมิน" tag on the Ticket card | UI, about 70 s |
| AC-13 | Done Tickets show estimate against actual | same as AC-12, then submit and accept; open `b1`'s page | Done list shows estimate, actual and the over-estimate tag | UI, about 70 s |
