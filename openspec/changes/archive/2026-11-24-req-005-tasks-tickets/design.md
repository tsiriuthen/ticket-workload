# Design: REQ-005 Tasks and Tickets

Choices marked **(proposal)** are not dictated by the requirement. The tech lead accepts or changes them at G2; the SA answers the questions at the end.

**G2 review, 2026-11-24:** approved as proposed. The tech lead accepted T1–T7 and the SA accepted S1–S6 as proposed (see the end of this file).

## Modules
- **`tasks` (new module)** owns Tasks, revisions, Tickets, participants, history, the Ticket state machine, Todo and Follow up. **(proposal T1)** A module of its own, because REQ-006 to REQ-009 and REQ-013 build on it.
- **`organizations`** keeps the chart. New lookups in `contracts.ts`, built on the existing pure `headOf` (REQ-003):
  - `headOfMember(tx, orgId, userId)`: `{ kind: 'USER', userId } | { kind: 'EXECUTIVES' }`, from the chart as it is now (REQ-005 BR-12, BR-15)
  - `canApproveFor(tx, orgId, approverId, assigneeId)`: true when the approver is that head, or an active executive when the head is the executives
  - `headsOf(tx, orgId, assigneeIds)`: the head of each assignee in one read, for Todo
  - `memberAccess` and `activeMemberIds` (existing) for the active checks
- **`projects`** gets a `contracts.ts`:
  - `projectForTasks(tx, orgId, projectId)` returns `{ exists, name, code, opensTasks, closed }`, using the existing `opensTasks` (REQ-004 BR-14a)
  - new event `project.status-changed.v1`, emitted on every status change with payload `{ organizationId, projectId, from, to, actorUserId, at }`
- **Closing a project (REQ-005 BR-27).** `tasks` subscribes to `project.status-changed.v1`. When `to` is `CLOSED`, it cancels every Ticket of that project that is not cancelled. It writes one history entry per Task, `CANCELLED_BY_PROJECT_CLOSE`, with the actor.
  - **(proposal T2)** An event and not a direct call, so `projects` never imports `tasks` and the modules don't depend on each other in a cycle.
  - The outbox delivers within about a second. Until then every Ticket action except cancel checks `projectForTasks(...).closed` and is refused with `PROJECT_CLOSED`, so nothing moves on in a closed project.
  - The warning before closing comes from `GET /tasks/open-count?projectId=`, which the web calls before it sends Close.
- **Event `task.ticket-cancelled.v1`** `{ organizationId, taskId, ticketId, assigneeUserId, actorUserId, reason: 'REQUESTER' | 'PROJECT_CLOSED', at }`. **(proposal T3)** Emitted now with no subscriber, so REQ-008 can tell the assignee (BR-19) without touching this module.

## Data (additive migration)

| Table | Columns | Notes |
| --- | --- | --- |
| `Task` | `id`, `organizationId`, `projectId`, `requesterUserId`, `revision` int, `title`, `details`, `priority` (`LOW`, `NORMAL`, `HIGH`, `URGENT`, default `NORMAL`), `dueAt?` timestamptz, `createdAt`, `updatedAt` | Current revision's fields are copied here for lists. |
| `TaskRevision` | `taskId`, `organizationId`, `revision`, `title`, `details`, `priority`, `dueAt?`, `createdBy`, `createdAt` | Primary key `(taskId, revision)`. Revision 1 is written at creation (BR-8a). |
| `Ticket` | `id`, `organizationId`, `taskId`, `assigneeUserId`, `status`, `estimateMinutes?`, `estimatedRevision?`, `everEstimated` bool, `reason?`, `createdAt`, `updatedAt` | Status: `WAITING_ESTIMATE`, `REJECTED`, `WAITING_REQUESTER`, `HOLD`, `WAITING_HEAD`, `SENT_BACK`, `IN_PROGRESS`, `CANCELLED` (BR-21). Partial unique index `(taskId, assigneeUserId)` where status ≠ `CANCELLED`, so one live Ticket per person per Task (BR-7). CHECK `estimateMinutes > 0`. |
| `TaskParticipant` | `taskId`, `organizationId`, `userId`, `role` (`REQUESTER`, `ASSIGNEE`, `FORMER_ASSIGNEE`, `HEAD`) | Primary key `(taskId, userId, role)`. Who may open the Task (BR-25) and whose Follow up it is in (BR-24). A head is added when they approve or decline. |
| `TaskHistory` | `id`, `taskId`, `ticketId?`, `organizationId`, `at`, `actorUserId?`, `action`, `details` json | Actions: `CREATED`, `EDITED`, `ESTIMATED`, `REJECTED`, `TIME_APPROVED`, `TIME_DECLINED`, `HEAD_APPROVED`, `HEAD_SKIPPED`, `HEAD_DECLINED`, `RESENT`, `REASSIGNED`, `CANCELLED`, `CANCELLED_BY_PROJECT_CLOSE` (BR-26). |

- **Row-level security:** every table has `organizationId`, a policy on `current_setting('app.org_id', true)`, and FORCE RLS, like `Project`. A database test proves organisation B reads none of A's rows (AC-20).
- **Estimate** is stored as total minutes and entered as hours plus minutes (BR-9). **(proposal T4)** Total minutes keep REQ-007 sums simple. The API takes `{ hours, minutes }`, both integers, with `hours ≥ 0` and `0 ≤ minutes ≤ 59` and a total above 0.
- **Due date** is stored in UTC as `timestamptz` and shown in the user's time zone (requirement section 6).
- **Lengths (proposal T5):** none are given by the requirement, so these are proposed:
  - title: 1–200 characters after trimming
  - details: 1–10,000 characters
  - reasons: 1–1,000 characters
  - assignees: up to 50 per Task

## Rules in code (pure functions, `tasks/domain`)
- **`transition(status, action)`** returns the next status or a refusal. This table is the whole state machine:

  | From | Action | By | To |
  | --- | --- | --- | --- |
  | `WAITING_ESTIMATE` | `ESTIMATE` | assignee | `WAITING_REQUESTER` |
  | `WAITING_ESTIMATE` | `REJECT` (reason) | assignee | `REJECTED` |
  | `WAITING_REQUESTER` | `APPROVE_TIME` | Requester | `WAITING_HEAD`, or `IN_PROGRESS` when the Requester is the direct head |
  | `WAITING_REQUESTER` | `DECLINE_TIME` | Requester | `HOLD` |
  | `HOLD` | `ESTIMATE` | assignee | `WAITING_REQUESTER` |
  | `WAITING_HEAD` | `HEAD_APPROVE` | the head now | `IN_PROGRESS` |
  | `WAITING_HEAD` | `HEAD_DECLINE` | the head now | `SENT_BACK` |
  | `REJECTED`, `SENT_BACK` | `RESEND` (optional edit) | Requester | `WAITING_ESTIMATE`, estimate cleared |
  | `REJECTED`, `SENT_BACK` | `REASSIGN` (user) | Requester | `WAITING_ESTIMATE` with the new assignee |
  | any but `CANCELLED` | `CANCEL` | Requester | `CANCELLED` |

- **`isDirectHead(head, requester)`** (BR-13): true when `head` is `USER` and is the Requester. When `head` is `EXECUTIVES` it is true if the Requester is an active executive; see SA question S1.
- **`taskStatus(ticketStatuses)`** (BR-22): the first rule that matches decides the status.
  1. All Tickets cancelled → `CANCELLED`
  2. All non-cancelled Tickets done → `DONE` (no such Ticket status until REQ-006, so not reachable yet)
  3. Any Ticket in progress → `IN_PROGRESS`
  4. All non-cancelled Tickets are `WAITING_REQUESTER` or `WAITING_HEAD` → `WAITING_APPROVAL`
  5. Otherwise → `PENDING`
- **`canEditTask(tickets)`** (BR-8): every non-cancelled Ticket is `WAITING_ESTIMATE` and none has ever had an estimate (`everEstimated`). Editing while resending is part of `RESEND`.
- **`todoRole(ticket, userId, head)`** and **`followsUp(ticket, participants, userId)`** (BR-23, BR-24):
  - Todo:
    - for the assignee: `WAITING_ESTIMATE`, `HOLD`, `IN_PROGRESS`
    - for the Requester: `WAITING_REQUESTER`, `REJECTED`, `SENT_BACK`
    - for the current head: `WAITING_HEAD`
  - Follow up: any other Ticket that is not cancelled, where the user is the Requester, the assignee, or a head who decided on it.
- **`validDue(dueAt, now)`** (BR-5): `dueAt > now`.

## API
| Route | Who | Notes |
| --- | --- | --- |
| `POST /tasks` `{ projectId, title, details, priority?, dueAt?, assigneeUserIds[] }` | active member | project must open Tasks; assignees active, distinct, not the Requester |
| `GET /tasks/{id}` | participant, or the current head of a Ticket waiting for head approval | Task, current revision, Tickets, history; 404 for anyone else (BR-25) |
| `GET /tasks/{id}/revisions/{n}` | same | an old revision |
| `PATCH /tasks/{id}` `{ title?, details?, priority?, dueAt? }` | Requester | only while `canEditTask`; new revision |
| `POST /tickets/{id}/estimate` `{ hours, minutes }` | assignee | from waiting estimate or Hold; records `estimatedRevision` |
| `POST /tickets/{id}/reject` `{ reason }` | assignee | |
| `POST /tickets/{id}/approve-time`, `/decline-time` | Requester | |
| `POST /tickets/{id}/head-approve`, `/head-decline` `{ reason? }` | head now | `canApproveFor` |
| `POST /tickets/{id}/resend` `{ title?, details?, priority?, dueAt? }` | Requester | a new revision when any field is given |
| `POST /tickets/{id}/reassign` `{ userId }` | Requester | old assignee becomes `FORMER_ASSIGNEE` |
| `POST /tickets/{id}/cancel` | Requester | |
| `GET /me/todo`, `GET /me/follow-up` | active member | Ticket rows with the Task title, project, status and the step that is waiting |
| `GET /tasks/open-count?projectId=` | anyone who may change the project's status | number of open Tasks, for the close warning |

Errors:
- Task and Ticket: `TASK_NOT_FOUND`, `TASK_FORBIDDEN`, `TASK_NOT_EDITABLE`, `TICKET_NOT_FOUND`, `TICKET_STATE_CHANGED`
- Fields: `TASK_TITLE_REQUIRED`, `TASK_DETAILS_REQUIRED`, `TASK_DUE_IN_PAST`, `ESTIMATE_INVALID`, `REJECT_REASON_REQUIRED`
- Assignees: `ASSIGNEE_REQUIRED`, `ASSIGNEE_IS_REQUESTER`, `ASSIGNEE_NOT_ACTIVE`, `ASSIGNEE_DUPLICATE`
- Projects: `PROJECT_NOT_OPEN_FOR_TASKS`, `PROJECT_CLOSED`

The web app shows each error in Thai and English.

## Concurrency and duplicates
- **Ticket steps:** each step is one transaction. It updates the Ticket only from the expected status (`UPDATE … WHERE id = ? AND status = ?`), then writes history, participants and events.
  - If no row changed, the step answers `TICKET_STATE_CHANGED` (409).
  - This is how "the first executive decides" works (BR-14): the second executive gets 409, and so does a double click.
- **Editing a Task and resending:** the transaction locks the Task row (`SELECT … FOR UPDATE`) and checks the Tickets. It then writes the new revision and bumps `Task.revision`, so two edits never share a revision number.
- **Head moves (BR-15):** the head is looked up inside the approving transaction, from the chart at that moment. No head is stored on the Ticket, so a move needs no event.
- **Project closed while a step runs:** the close event's handler and a Ticket step both update the Ticket only from its expected status. Whichever commits second either does nothing or gets 409. The handler is idempotent: an already cancelled Ticket is skipped.
- **Creating the same Task twice (proposal T6):** there is no idempotency key. The web disables the button while sending, and a second identical Task is allowed, because two Tasks with the same title are legal.

## Web
- **Sidebar:** Todo (the landing page after choosing an organisation, **proposal T7**) and Follow up.
- **Lists:** both show Ticket rows with the Task title, project code, priority tag, due date, the Ticket status, and the Task status.
- **New task dialog:** opened from the project details and from Todo (with a project picker that offers only projects open for Tasks). It has a member multi-select and a date-time picker.
- **Task details page:**
  - header with the Task status and revision; "revision N is newer than the one you estimated" for an assignee
  - Tickets table with the action buttons the user may press
  - dialogs for the estimate (hours and minutes), the rejection reason, resend (with the fields) and reassign
  - history list and old revisions
- **Project details:** Close shows a confirm dialog with the open Task count when it is above zero.
- **Code layout:** styles go in `src/styles/tasks.css` and templates in `.html` files (CLAUDE.md section 4).

## Questions for the SA
| # | Question | Proposal |
| --- | --- | --- |
| S1 | The assignee heads a top-level team, so their head is "the executives". If the Requester is an executive, is the head step skipped (BR-13)? | Yes: any executive counts as that member's direct head (REQ-003) |
| S2 | The assignee is an executive and heads a top-level team, so they are among their own approvers. May they approve their own Ticket? | No: the assignee never approves their own Ticket; another executive must |
| S3 | An assignee is made inactive while their Ticket is open. | The Ticket stays as it is; the Requester may cancel it at any step (BR-19). Changing the assignee stays limited to rejected or sent-back Tickets, as BR-18 says |
| S4 | May an assignee reject from Hold instead of sending a new estimate? | No: from Hold only a new estimate (BR-11); the Requester may cancel |
| S5 | Does a head's decline need a reason? | Optional reason, shown to the Requester and kept in history |
| S6 | Is a head who will approve later allowed to open the Task before it reaches them? | No: they can open it from "waiting for head approval" onward, and keep access after deciding (BR-25) |

## Decisions at G2 review (2026-11-24)
| # | Question | Decision |
| --- | --- | --- |
| T1–T7 | Technical proposals in this file | All accepted by the tech lead |
| S1 | Executive Requester, assignee heads a top-level team | As proposed: the head step is skipped |
| S2 | Executive approving their own Ticket | As proposed: not allowed; another executive decides |
| S3 | Assignee made inactive with an open Ticket | As proposed: the Ticket stays; the Requester may cancel |
| S4 | Rejecting from Hold | As proposed: not allowed; only a new estimate |
| S5 | Reason on a head decline | As proposed: optional, shown to the Requester and kept in history |
| S6 | Later head opening the Task early | As proposed: from waiting for head approval onward, and after deciding |

## Implementation notes (G3, 2026-11-24)
Small choices made while coding, inside what the requirement and the decisions above allow:

| # | Note |
| --- | --- |
| I1 | `GET /tasks/open-count` answers any active member, not only people who may change the project's status: `tasks` cannot read project rights without a new contract, and the answer is only a number. The web shows the warning to whoever presses Close. |
| I2 | A head's optional decline reason (S5) is kept in `Ticket.reason`, the same field as a rejection reason; the history keeps both. |
| I3 | Todo and Follow up list one row per Ticket. A head's Follow up comes from their own approve or decline in that Ticket's history; the `HEAD` participant row only gives read access to the Task. |
| I4 | Anyone who cannot open the Task also gets 404 for its Tickets (`TICKET_NOT_FOUND`), so a Ticket's existence is not revealed. Involved people who may not press a step get 403 `TASK_FORBIDDEN`. |
| I5 | `Ticket.everEstimated` closes the plain edit for good (BR-8). It is cleared when the Ticket goes to a new assignee, who has not estimated yet. |
| I6 | A resend with no changed fields keeps the revision; the web sends only the fields that changed. |
| I7 | An archived project never opens Tasks (`projectForTasks().opensTasks` is false). |
| I8 | Todo as the landing page (T7) changed the URL that earlier e2e tests expect after choosing an organisation, from `/status` to `/todo`. Those tests now click through to the status page where they check Trial details. |
