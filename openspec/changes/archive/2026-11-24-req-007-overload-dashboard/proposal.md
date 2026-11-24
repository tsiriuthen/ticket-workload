Source: REQ-007 ([requirement](../../../../requirements/REQ-007-overload-dashboard/requirement.md), review status READY in round 4, signed 2026-11-24)

# Proposal: workload, overload warnings, team and project dashboards, and the member page

## Why
The client measures success by one thing: nobody is assigned work beyond what they can do (G1). Heads cannot see today who is overloaded and who has room (D5).

This change does four things:
- **Workload:** works out each person's workload from their Tickets that are in progress, submitted or in Recheck, against their working hours per day.
- **Warning:** warns the person assigning work when they choose someone overloaded or nearly overloaded.
- **Ticket over its estimate:** marks a Ticket that has run longer than its estimate.
- **Dashboards:** a team dashboard, a page per member, and a dashboard on each project.

## What Changes
- **Workload (new capability `workload`):**
  - **Workload:** the estimated hours of a person's Tickets that are in progress, submitted or in Recheck, using the full estimate.
  - **Days of work:** workload ÷ the person's working hours per day, shown with one decimal.
  - **Levels:**
    - overloaded when the workload is more than one working day
    - nearly overloaded when it is more than 80% of one working day
    - inactive members are not counted
  - **Ticket over its estimate:** a Ticket is over its estimate when the clock time since its latest start is longer than its estimate. A done Ticket compares its actual time with its estimate.
  - **Warning when choosing people:** opening a Task, adding assignees, changing the assignee and transferring all show a warning for each person overloaded or nearly overloaded. The warning gives their days of work. Nothing is blocked.
  - **Team dashboard:**
    - a head sees their team and every team under it
    - executives and admins see everyone
    - an employee sees themself
    - each row shows the name, team, days of work, hours per day and level
  - **Member page:**
    - a page of its own for each member, which every active member can open
    - it shows contact, roles, team, hours per day, current workload, Tickets not yet finished, and done Tickets with estimate against actual time
    - editing that was in the members dialog moves here, with the same rights
  - **Project dashboard:** on the project page, the people with Tickets not yet finished in that project are listed with their hours in the project and their overall days of work, next to the number of Tasks by status.
- **Members (UI only, no rule change):** the members list links to the member page, and the edit dialog is gone.

## Coverage of the requirement

### REQ-007 v4
| Item | Covered by (capability: requirement → scenario) |
| --- | --- |
| BR-1 workload: in progress, submitted, Recheck; full estimate | workload: Workload of a person → AC-1, AC-2 |
| BR-2 days of work | workload: Workload of a person → AC-1, AC-2 |
| BR-3 overloaded and nearly overloaded | workload: Overload levels → AC-1, AC-8 |
| BR-4 Ticket over its estimate | workload: Ticket over its estimate → AC-12, AC-13 |
| BR-5 inactive members not counted | workload: Team dashboard → AC-5 |
| BR-6 telling people work has arrived | out of this change: REQ-008 |
| BR-7, BR-8 warning when choosing people | workload: Warning when choosing people → AC-9 |
| BR-9 who sees the team dashboard | workload: Team dashboard → AC-3, AC-4 |
| BR-10 what the team dashboard shows | workload: Team dashboard → scenario "Overloaded and with room" (BR-10) |
| BR-11 web only, figures at viewing time | workload: Team dashboard (no export) |
| BR-12, BR-12a, BR-13 member page | workload: Member page → AC-6, AC-10, AC-13 |
| BR-14, BR-15 project dashboard | workload: Project dashboard → AC-11 |
| REQ-001 BR-15 isolation | workload: Isolation of workload → AC-7 |
| AC-1 … AC-13 | one scenario each, marked `Source: REQ-007 AC-n` |

## Impact
- **api/:**
  - `tasks` gets the workload rules (`tasks/domain/workload.ts`) and routes under `/workload`
  - `organizations/contracts.ts` gets `workloadPeople`, which returns hours per day and team, and `visibleMembers`, which works out who the caller may see on the team dashboard
  - no migration: everything is worked out from existing tables
- **web/:**
  - Dashboard page in the sidebar
  - member page at `/members/:userId`, with the editing moved from the members dialog
  - project dashboard section on the project page
  - warnings in the New task, Add assignees, Change assignee and Transfer dialogs
  - an "over estimate" tag on Tickets
- **e2e/:** `req-007-overload-dashboard.spec.ts` with a test plan; REQ-002 and REQ-003 tests that used the edit dialog now use the member page. Written per AC, run at final verification (CLAUDE.md G4).

## Out of scope (from the requirement)
- Report and Export (R1-Q11)
- Blocking assignment to overloaded people: warn only (R1-Q10)
- Notifying people when a Ticket reaches their step → REQ-008
- Using actual time for anything else (R26-Q2 "later")
- Working days or holidays in the calculation

Approved-by: Tarathep Siriuthen (SA, Tech lead) 2026-11-24
