# Design: REQ-006 work, submit, transfer, more Tickets and Mark as Done (with REQ-005 v5)

Choices marked **(proposal)** are not dictated by the requirements. The tech lead accepts or changes them at G2; the SA answers the questions at the end.

**G2 review, 2026-11-24:** approved as proposed. The tech lead accepted T1–T4 and the SA accepted S1–S4 as proposed (see the end of this file).

## Modules
- **`tasks`** keeps everything: the wider Ticket state machine, Task completion, transfers and added Tickets. No new module (**proposal T1**): these are steps of the same Ticket.
- **`organizations`** adds one lookup in `contracts.ts`: `sameTeam(tx, orgId, a, b)` returns true when both are active members with the same non-empty `teamId` (REQ-006 BR-10). A team head sits in the parent team, so a head and their own members are not "same team", as the requirement says.
- **`projects`:** no change. Tasks still uses `projectForTasks` and the `project.status-changed.v1` event.
- **Event `task.ticket-changed.v1`** `{ organizationId, taskId, ticketId, assigneeUserId, actorUserId, action, from, to, at }` is emitted on every Ticket step, next to the existing `task.ticket-cancelled.v1`. **(proposal T3)** It has no subscriber yet. REQ-008 can then notify the Requester on submit and the new person on a transfer request without touching this module.

## Data (migration)

| Table | Change | Notes |
| --- | --- | --- |
| `TicketStatus` enum | add `WAITING_START`, `SUBMITTED`, `RECHECK`, `DONE`, `WAITING_TRANSFER` | REQ-006 BR-23, REQ-005 v5 BR-21 |
| `Ticket` | add `startedAt?`, `doneAt?` (Actual Finish), `solution?`, `note?` (Recheck), `transferToUserId?`, `transferFromStatus?` | All nullable, so existing rows stay valid. `solution` and `note` hold the latest text; every one is also in the history. |
| `Task` | add `markedDoneAt?`, `markedDoneBy?` | Set by Mark as Done (REQ-006 BR-20) |
| `TaskHistoryAction` enum | add `STARTED`, `SUBMITTED`, `ACCEPTED`, `RETURNED`, `RESTARTED`, `TRANSFER_REQUESTED`, `TRANSFER_ACCEPTED`, `TRANSFER_DECLINED`, `TRANSFER_CANCELLED`, `TICKETS_ADDED`, `MARKED_DONE` | REQ-006 BR-26 |
| `TaskParticipantRole` enum | add `TRANSFER_TARGET` | Read access while asked to take a Ticket (BR-15); removed when the transfer ends |
| index `Ticket_taskId_assigneeUserId_live_key` | replace: `WHERE status NOT IN ('CANCELLED', 'DONE')` | REQ-006 BR-17, BR-19 |

- **Existing Tickets in progress (proposal T2):** the migration sets `startedAt` to their `updatedAt`, so the time shown is the approval time. The data is sample data.
- **Replacing the index (proposal T2):** dropping and recreating it in one migration is not purely additive, an exception to CLAUDE.md rule 8, like REQ-004 T4. The new rule cannot work while the old index exists, and the new index is looser, so no existing row breaks.
- **Row-level security:** no new tables. The new columns live in tables already under FORCE RLS.
- **Lengths:** solution and note are 1–500 characters after trimming (REQ-006 BR-4, BR-7).
- **Times** are `timestamptz` in UTC and shown in the user's time zone. The elapsed time shown is `doneAt − startedAt` (BR-3).

## Rules in code (`tasks/domain`)
- **`transition(status, action, requesterIsHead)`** grows. New and changed rows:

  | From | Action | By | To |
  | --- | --- | --- | --- |
  | `WAITING_REQUESTER` | `APPROVE_TIME` | Requester | `WAITING_HEAD`, or `WAITING_START` when the Requester is the direct head (was `IN_PROGRESS`) |
  | `WAITING_HEAD` | `HEAD_APPROVE` | the head now | `WAITING_START` (was `IN_PROGRESS`) |
  | `WAITING_START` | `START` | assignee | `IN_PROGRESS`, `startedAt = now` |
  | `IN_PROGRESS` | `SUBMIT` (solution) | assignee | `SUBMITTED` |
  | `SUBMITTED` | `ACCEPT` | Requester | `DONE`, `doneAt = now` |
  | `SUBMITTED` | `RETURN` (note) | Requester | `RECHECK` |
  | `RECHECK` | `RESTART` | assignee | `IN_PROGRESS`, `startedAt = now` |
  | `WAITING_ESTIMATE`, `WAITING_START`, `IN_PROGRESS`, `RECHECK` | `REQUEST_TRANSFER` (user) | assignee | `WAITING_TRANSFER`, remembers `transferFromStatus` |
  | `WAITING_TRANSFER` | `ACCEPT_TRANSFER` | the person asked | `afterTransfer(from)`, new assignee, `startedAt` cleared |
  | `WAITING_TRANSFER` | `DECLINE_TRANSFER` | the person asked | `transferFromStatus` |
  | `WAITING_TRANSFER` | `CANCEL_TRANSFER` | assignee | `transferFromStatus` |
  | any but `CANCELLED`, `DONE` | `CANCEL` | Requester | `CANCELLED` |

- **`afterTransfer(from)`** (BR-12):
  - `WAITING_ESTIMATE` stays `WAITING_ESTIMATE`
  - `WAITING_START` and `IN_PROGRESS` become `WAITING_START`
  - `RECHECK` stays `RECHECK`
- **`taskStatus(statuses, markedDone)`** (BR-21): the first rule that matches decides.
  1. All cancelled → `CANCELLED`
  2. Marked done → `DONE`
  3. All non-cancelled are `DONE` → `ALL_DONE`
  4. Any `WAITING_START`, `IN_PROGRESS`, `SUBMITTED` or `RECHECK` → `IN_PROGRESS`
  5. All Tickets that are neither cancelled nor done wait for the Requester or a head → `WAITING_APPROVAL`
  6. Otherwise → `PENDING`
- **`isLive(status)`:** neither `CANCELLED` nor `DONE` (BR-19). It is used by the index, by adding Tickets and by transfers.
- **`turnOf`** (BR-25):
  - the assignee for `WAITING_START`, `IN_PROGRESS` and `RECHECK`
  - the Requester for `SUBMITTED`
  - the person asked for `WAITING_TRANSFER`
  - nobody for `DONE` and `CANCELLED`
  - Follow up adds the current assignee and the Requester for `WAITING_TRANSFER`

## API (new routes)
| Route | Who | Notes |
| --- | --- | --- |
| `POST /tickets/{id}/start` | assignee | from waiting to start |
| `POST /tickets/{id}/submit` `{ solution }` | assignee | from in progress |
| `POST /tickets/{id}/accept` | Requester | from submitted → done |
| `POST /tickets/{id}/return` `{ note }` | Requester | from submitted → Recheck |
| `POST /tickets/{id}/restart` | assignee | from Recheck |
| `POST /tickets/{id}/transfer` `{ userId }` | assignee | same team (`sameTeam`), active, not the Requester, no live Ticket in the Task |
| `POST /tickets/{id}/transfer/accept`, `/transfer/decline` | the person asked | |
| `POST /tickets/{id}/transfer/cancel` | assignee | |
| `POST /tasks/{id}/tickets` `{ assigneeUserIds[] }` | Requester | Task not done or cancelled; project opens Tasks; assignees as REQ-005 BR-6 with live Tickets only |
| `POST /tasks/{id}/mark-done` | Requester | only when the status is all work done |

- **Todo row for Mark as Done (proposal T4):** `GET /me/todo` also returns one row per Task in "all work done" for its Requester (`kind: 'MARK_DONE'`), because its Tickets have left the lists (BR-25).
- **New errors:**
  - `SOLUTION_REQUIRED`, `NOTE_REQUIRED`
  - `TRANSFER_NOT_SAME_TEAM`, `TRANSFER_NO_TEAM`
  - `TASK_CLOSED` (adding to a Task that is done or cancelled), `TASK_NOT_ALL_DONE`
- **Existing errors are reused:** `TICKET_STATE_CHANGED`, `ASSIGNEE_*`, `PROJECT_NOT_OPEN_FOR_TASKS`, `PROJECT_CLOSED`

## Concurrency and duplicates
- **Ticket steps:** every new step uses the same compare-and-set update on the Ticket's status. Two people pressing at once, such as accept and cancel, or accept transfer and cancel transfer, give one success and one 409.
- **Adding Tickets** locks the Task row like resend does. The live-Ticket index is the last guard against adding the same person twice.
- **Mark as Done** locks the Task row and checks again that the status is all work done, so it cannot race an added Ticket.
- **Closing a project:** the subscriber cancels only live Tickets (`isLive`), each updated from its status as read, and stays idempotent.

## Web
- **Task details:**
  - per Ticket: start and finish times, elapsed time, solution and note
  - the new buttons by role: Start, Submit, Accept, Return, Restart, Transfer, and Accept, Decline or Cancel transfer
  - dialogs for the solution, the note and the transfer target, with team members only
- **Task header:** "Add assignees" (Requester, Task open) and "Mark as Done" (Requester, all work done)
- **Todo:** rows for Tasks to mark done
- **REQ-005 screens:** after approval they show waiting to start

## Questions for the SA
| # | Question | Proposal |
| --- | --- | --- |
| S1 | Can the Requester transfer a Ticket, or only the assignee? | Only the assignee (R2-Q9); the Requester can cancel and add a Ticket instead |
| S2 | When a transfer is accepted, does the old assignee's start time stay in the history? | Yes; every start is a history entry, the Ticket shows the latest |
| S3 | Is a transfer target who is made inactive while asked handled? | The request stays; the assignee can cancel it, the Requester can cancel the Ticket; an inactive member cannot accept |
| S4 | Can the Requester edit the Task (revision) while a Ticket is submitted or in Recheck? | Only as in REQ-005 BR-8: before any estimate, or when resending a rejected or sent-back Ticket |

## Decisions at G2 review (2026-11-24)
| # | Question | Decision |
| --- | --- | --- |
| T1–T4 | Technical proposals in this file | All accepted by the tech lead, including T2 (replace the live-Ticket index in this migration, an exception to CLAUDE.md rule 8) |
| S1 | Requester transferring | As proposed: only the assignee transfers |
| S2 | Earlier start times after a transfer | As proposed: every start stays in the history; the Ticket shows the latest |
| S3 | Transfer target made inactive | As proposed: the request stays, an inactive member cannot accept, the assignee may cancel it |
| S4 | Editing the Task while submitted or in Recheck | As proposed: only as REQ-005 BR-8 |

## Implementation notes (G3, 2026-11-24)
These are small choices made while coding, inside what the requirements and the decisions above allow:

| # | Note |
| --- | --- |
| I1 | The migration is in two parts. PostgreSQL cannot use a new enum value in the transaction that adds it. Part 1 adds the enum values and the columns. Part 2 replaces the live-Ticket index (T2) and backfills `startedAt`, lifting FORCE RLS on `Ticket` only around the backfill, as REQ-004 I3 did. |
| I2 | The `TRANSFER_TARGET` participant row exists only while the transfer waits. It is removed when the transfer is accepted, declined or cancelled, or when the Ticket is cancelled, so the person asked loses read access unless they took the Ticket. |
| I3 | The Transfer dialog lists only the assignee's teammates, read from `GET /org-chart` (same `teamId`, not the Requester). The API checks again with `sameTeam`. |
| I4 | `task.ticket-changed.v1` is emitted after every Ticket step, cancel included, next to `task.ticket-cancelled.v1` (T3). |
| I5 | A transfer target cannot be the Requester (REQ-005 BR-6) or the assignee themself. An inactive target fails `sameTeam` and gets `TRANSFER_NOT_SAME_TEAM` (S3). |
| I6 | Adding Tickets and Mark as Done both lock the Task row. An added Ticket and Mark as Done never both succeed, which the DB test of the race shows. |
| I7 | The Todo row for Mark as Done (T4) has `kind: 'MARK_DONE'` and no Ticket. It is listed first. |
| I8 | Existing REQ-005 DB tests now expect waiting to start after approval (AC-10, AC-11, AC-13). AC-21 presses Start before checking in progress. |
