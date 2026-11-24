# Design: REQ-007 workload, overload warnings, dashboards and the member page

Choices marked **(proposal)** are not dictated by the requirement. The tech lead accepts or changes them at G2; the SA answers the questions at the end.

**G2 review, 2026-11-24:** approved as proposed. The tech lead accepted T1–T4 and the SA accepted S1–S3 as proposed (see the end of this file).

## Modules
- **`tasks` computes workload (proposal T1).** Workload is a reading of Tickets, which `tasks` owns, so the rules (`tasks/domain/workload.ts`) and routes (`tasks/workload.routes.ts`) live there. A separate `workload` module would have to read another module's tables, or call `tasks` for every number.
- **`organizations`** adds two lookups to `contracts.ts`:
  - `workloadPeople(tx, orgId, userIds?)` returns `[{ userId, name, teamId, teamName, hoursPerDay, active }]`, for every active member when no ids are given
  - `visibleMembers(tx, orgId, viewerId)` returns the user ids the viewer sees on the team dashboard (REQ-007 BR-9):
    - every active member for executives and admins
    - otherwise the members of the team the viewer heads and of every team under it, plus the viewer
    - otherwise only the viewer
- **`accounts`:** existing `profilesOf` for names and contacts on the member page.
- **No events and no stored numbers (proposal T2).** Every figure is worked out when a page asks (BR-11). It is one query over the organisation's live Tickets, grouped by assignee, and the sample organisations are small. If it gets slow, a read model fed by `task.ticket-changed.v1` can replace it without changing the API.

## Data
No migration. The figures come from:
- `Ticket` (status, assignee, estimate, start, finish)
- `Task` (project)
- `Membership` (`hoursPerDay`, `teamId`, status)
- `Team` (tree)

Everything is read inside `withOrg`, so row-level security limits it to the chosen organisation (REQ-007 AC-7).

## Rules in code (`tasks/domain/workload.ts`)
- **`COUNTED`:** `IN_PROGRESS`, `SUBMITTED`, `RECHECK` (BR-1, R28-Q1).
- **`workloadOf(estimateMinutes[], hoursPerDay)`** returns `{ minutes, days, level }` (BR-1 to BR-3):
  - `days = minutes / 60 / hoursPerDay`, rounded to one decimal for display only
  - `level` is `OVER` when `minutes > hoursPerDay × 60`
  - `level` is `NEAR` when `minutes > 0.8 × hoursPerDay × 60`
  - otherwise `level` is `OK`
- **`overEstimate(ticket, now)`** (BR-4):
  - true when the status is counted and `now − startedAt > estimate`
  - for a done Ticket, true when `doneAt − startedAt > estimate`
  - false without a start time
- **Levels use the same unit everywhere:** the warning, the team dashboard, the member page and the project dashboard all call `workloadOf`.

## API (new routes, all for active members)
| Route | Who | Returns |
| --- | --- | --- |
| `GET /workload/people?ids=a,b` | any active member | `[{ userId, minutes, days, level, hoursPerDay }]` for the warning (BR-7, BR-8); unknown or inactive ids are left out |
| `GET /workload/team` | any active member | rows for `visibleMembers`: `{ userId, name, team, days, hoursPerDay, level }` (BR-9, BR-10) |
| `GET /workload/members/{userId}` | any active member | the person's workload, live Tickets and done Tickets with `estimateMinutes`, `startedAt`, `doneAt`, `actualMinutes` and `overEstimate` (BR-12) |
| `GET /workload/projects/{projectId}` | any active member (projects are visible to all, REQ-004 BR-2) | people with live Tickets in the project, each with minutes in this project and overall days and level, plus Task counts by Task status (BR-14, BR-15) |

- **Tickets on the member page (SA question S1, proposal):**
  - the Task title and a link appear only when the viewer may open that Task (REQ-005 BR-25)
  - other viewers see the project code, the status, the estimate and the times, without the title
- **Task counts on the project dashboard** use the existing `taskStatus` of REQ-005 v5 and REQ-006.
- **Errors:** `MEMBER_NOT_FOUND`, `PROJECT_NOT_FOUND`.

## Concurrency and duplicates
Read-only: no writes, so no races. The numbers are as of the moment the page asks (BR-11).

## Web
- **Dashboard page** (sidebar item "Dashboard"):
  - a table of the visible people, sorted overloaded first
  - a level tag (overloaded, nearly overloaded, has room)
  - each name links to the member page
- **Member page** `/members/:userId`:
  - header with name, roles and status
  - contact
  - team and hours per day
  - workload card with hours, days and level
  - Tickets not yet finished, with an over-estimate tag
  - done Tickets with estimate against actual time
  - edit actions by rights: roles, active or inactive, team, hours per day, moved from the members dialog (BR-13)
  - **(proposal T3)** the members list keeps its tabs and the invite form; a name opens the member page
- **Project page:** a "Workload" section with the people table and the Task counts by status.
- **Warnings (proposal T4):** the New task, Add assignees, Change assignee and Transfer dialogs ask `GET /workload/people` for the people chosen. They show one warning line per person overloaded or nearly overloaded, with their days of work. Submit stays enabled.
- **Ticket card:** an "over estimate" tag when `overEstimate`; the Task detail API adds the flag.
- **Code layout:** styles in `src/styles/workload.css`; templates in `.html` files.

## Questions for the SA
| # | Question | Proposal |
| --- | --- | --- |
| S1 | The member page is open to everyone, but REQ-005 BR-25 lets only the people involved open a Task. Should the member page show the titles of Tasks the viewer cannot open? | No: those rows show project, status, estimate and times without the title or a link |
| S2 | On the team dashboard, should a head also see members without a team who report to them (REQ-003 inviter)? | No: R26-Q8 says the project dashboard is enough for members without a team; they still appear to executives and admins, and on their own member page |
| S3 | The near level is "more than 80%": at exactly 80% or exactly one day, which level? | Strictly more: exactly 80% has room, exactly one day is nearly overloaded |

## Decisions at G2 review (2026-11-24)
| # | Question | Decision |
| --- | --- | --- |
| T1–T4 | Technical proposals in this file | All accepted by the tech lead |
| S1 | Task titles on the member page | As proposed: only for Tasks the viewer can open; other rows show project, status, estimate and times |
| S2 | Members without a team on a head's team dashboard | As proposed: not shown; executives and admins see them, and so does their own page |
| S3 | Exactly 80% or exactly one day | As proposed: strictly more; exactly 80% has room, exactly one day is nearly overloaded |

## Implementation notes (G3, 2026-11-24)
These are small choices made while coding, inside what the requirement and the decisions above allow:

| # | Note |
| --- | --- |
| I1 | `GET /workload/people` removes duplicate ids and reads at most 200, enough for any assignee picker. |
| I2 | The member page reads contact and roles from the existing `GET /members` (REQ-002 BR-19, open to every member), and workload and Tickets from `GET /workload/members/{userId}`. |
| I3 | The members list keeps its `view-` and `edit-` test ids, which now link to the member page. The contact and edit dialogs are removed (T3), so REQ-002 and REQ-003 e2e tests that used them are updated in G4. |
| I4 | The member page edits roles, hours per day and active status, as the dialog did. Moving between teams stays on the OrgChart page (REQ-003), as before. |
| I5 | On the project dashboard, `projectMinutes` counts only Tickets that count towards workload. `projectTickets` counts every unfinished Ticket, so someone whose Ticket waits to start appears with 0 hours. |
| I6 | `teamSubtree` lives in the organizations domain next to the other chart rules, and its unit test sits there too. The architecture test keeps `tasks` from importing it. |
