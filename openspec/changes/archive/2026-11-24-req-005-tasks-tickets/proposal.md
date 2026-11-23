Source: REQ-005 ([requirement](../../../../requirements/REQ-005-tasks-tickets/requirement.md), review status READY in round 4, signed 2026-11-24)

# Proposal: Tasks and Tickets: opening work, estimates and two-step approval

## Why
Tasks are the core of the product (D1, D3). Today nobody can see who owns a piece of work, how long it was expected to take, or who agreed to it (B1, B2). A Requester opens a Task in a project, and it fans out into one Ticket per assignee. The assignee's estimate is the acceptance. The Requester then approves the time, and the assignee's head approves the work. Every person sees what waits for them in Todo and what they are following in Follow up. Overload warnings (REQ-007) and work, submit and transfer (REQ-006) build on these Tickets.

## What Changes
- **Tasks (new capability `tasks`):**
  - **Opening a Task:**
    - Any active member opens a Task in a project that is in development or active.
    - Required: title, details and priority. Priority is low, normal, high or urgent, and defaults to normal.
    - Optional: a due date and time, which must be later than the moment it is saved.
    - One or more assignees, each an active member other than the Requester. Each assignee gets their own Ticket.
  - **Estimate:** the assignee estimates in whole hours and minutes (minutes 0–59, total above zero). The estimate counts as accepting the work. The assignee may instead reject with a reason.
  - **Approvals:**
    - The Requester approves the time. Declining puts the Ticket on Hold until the assignee sends a new estimate.
    - The assignee's head then approves, using the REQ-003 chart at the moment of approval.
    - The head step is skipped only when the Requester is the assignee's direct head.
    - When several executives can approve, the first decision wins.
    - A head's decline sends the Ticket back to the Requester.
  - **After a rejection or send-back:**
    - The Requester edits and resends, which needs a new estimate, or changes the assignee, or cancels.
    - Any Ticket can be cancelled by the Requester at any step.
  - **Revisions:**
    - Task details can be edited before anyone estimates, and again when resending.
    - Each edit is a new revision. Old revisions stay readable, and each Ticket records the revision it was estimated against.
  - **Status:** eight Ticket statuses. A Task shows a single status worked out from its Tickets.
  - **Todo and Follow up:**
    - Todo lists what waits for the user.
    - Follow up lists what they are involved in but where it is not their turn.
    - Only the people involved can open a Task.
  - **History:** every step is recorded.
- **Projects (modified):** closing a project that still has open Tasks warns first. On confirmation, every open Ticket is cancelled and the Task history says why.
- **Organisations (contracts only, no behaviour change):** other modules can now look up "who is this member's head" through `contracts.ts`.

## Coverage of the requirement

### REQ-005 v4
| Item | Covered by (capability: requirement → scenario) |
| --- | --- |
| BR-1 any active member opens a Task, is the Requester | tasks: Opening a Task → AC-1 |
| BR-2 only projects in development or active | tasks: Opening a Task → AC-4 |
| BR-3 required and optional fields | tasks: Task fields → AC-1, AC-2 |
| BR-4 priority levels, default normal | tasks: Task fields → AC-1 |
| BR-5 due date and time in the future | tasks: Task fields → AC-3 |
| BR-6 assignees: active, not the Requester, at least one | tasks: Opening a Task → AC-1, AC-5 |
| BR-7 one Ticket per assignee, own status | tasks: Opening a Task → AC-1 |
| BR-8 edit before any estimate, and when resending | tasks: Editing a Task and revisions → AC-6, AC-21 |
| BR-8a revisions, estimated-against revision, other Tickets unchanged | tasks: Editing a Task and revisions → AC-21 |
| BR-9 estimate in hours and minutes, counts as acceptance | tasks: Estimating → AC-7 |
| BR-10 reject with a reason | tasks: Estimating → AC-8 |
| BR-11 Requester approves the time or puts it on Hold | tasks: Requester approves the time → AC-9 |
| BR-12 head of the assignee approves after the Requester | tasks: Head approval → AC-10, AC-13 |
| BR-13 skip only for the direct head | tasks: Head approval → AC-11, AC-12 |
| BR-14 first executive decides | tasks: Head approval → AC-13 |
| BR-15 the new head approves after a move | tasks: Head approval → AC-14 |
| BR-16 approved → in progress | tasks: Head approval → AC-11, AC-13 |
| BR-17 head declines → sent back | tasks: Rejection, send-back and resending → AC-15 |
| BR-18 resend (re-estimate), change assignee, cancel | tasks: Rejection, send-back and resending → AC-15, AC-16 |
| BR-19 cancel at any step | tasks: Cancelling a Ticket → AC-17 |
| BR-20 re-notify | out of this change: REQ-008 |
| BR-21 Ticket statuses | tasks: Ticket statuses → AC-7 … AC-17 |
| BR-22 single Task status | tasks: Task status → AC-18 (the "done" step arrives with Done in REQ-006) |
| BR-23 Todo | tasks: Todo and Follow up → AC-22, AC-23 |
| BR-24 Follow up, leaving it when done or cancelled | tasks: Todo and Follow up → AC-22 |
| BR-25 only involved people open a Task | tasks: Who can open a Task → AC-24 |
| BR-26 history of every step | tasks: Task history → AC-6, AC-17 |
| BR-27 closing a project with open Tasks | projects: Closing a project with open Tasks → AC-19 |
| REQ-001 BR-15 isolation | tasks: Isolation of Tasks → AC-20 |
| AC-1 … AC-24 | one scenario each, marked `Source: REQ-005 AC-n` |

## Impact
- **api/:**
  - new module `tasks`: Task, TaskRevision, Ticket, TaskParticipant and TaskHistory, all with RLS
  - `organizations/contracts.ts`: `headOfMember` and `isDirectHead`, built on the existing `headOf`
  - new `projects/contracts.ts`: `projectForTasks`
  - new event `project.status-changed.v1` from `projects`; `tasks` subscribes to it to cancel open Tickets
  - additive migration
- **web/:**
  - Todo and Follow up pages (sidebar)
  - "New task" dialog from the project details and from Todo
  - Task details: revision, Tickets with their actions, history and old revisions
  - close-project warning with the open Task count
- **e2e/:** `req-005-tasks-tickets.spec.ts` with a test plan, written per AC and run at final verification (CLAUDE.md G4)

## Out of scope (from the requirement)
- Attachments and comments on Tasks → REQ-013 (R21-Q10)
- Working, Submit with a Solution, Recheck, Done, Actual Finish, transfer, adding helpers → REQ-006
- Overload warnings at assignment and the Dashboard → REQ-007
- Web notifications, including telling an assignee their Ticket was cancelled, and re-notify → REQ-008
- Archiving Tasks → REQ-009
- Project Seniors deciding instead of heads (R15-Q7, R15-Q8)

Approved-by: Tarathep Siriuthen (SA, Tech lead) 2026-11-24
