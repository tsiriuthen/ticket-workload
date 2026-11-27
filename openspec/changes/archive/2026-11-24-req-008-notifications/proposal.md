Source: REQ-008 ([requirement](../../../../requirements/REQ-008-notifications/requirement.md), review status READY in round 3, signed 2026-11-24)

# Proposal: web notifications

## Why
Today people learn that work waits for them only by opening Todo. The client wants a notification in the web app whenever work reaches someone's step (R1-Q13, R27-Q3). They also want notifications when:
- a Ticket is cancelled
- someone's role or project position changes
- someone is invited
- a due date arrives

Requesters should also be able to remind people who have not answered. REQ-005 to REQ-007 left these for this change, and every Ticket step already emits an event (`task.ticket-changed.v1`, `task.ticket-cancelled.v1`).

## What Changes
- **Notifications (new capability `notifications`):**
  - **Bell:** a bell in the top bar shows the unread count. Its list shows the newest first. Opening one marks it read and goes to its Task, there is a "read all" button, and people can delete their own.
  - **Live updates:** new notifications appear without reloading the page.
  - **Ticket steps:** a Ticket that reaches someone's step notifies them, with the same steps as Todo:
    - estimate, Hold, waiting to start, Recheck for the assignee
    - approve the time, rejected, sent back, submitted, all work done for the Requester
    - waiting for head approval for the head, or every executive when the assignee heads a top-level team
    - waiting for transfer for the person asked
  - **Cancelled Tickets:** the assignee is notified, also when a project is closed.
  - **The person who acted** is not notified of their own step.
  - **Roles and positions:** role changes, and being set as or removed from a project position, notify that person.
  - **Invitations:** an invitation notifies the invited account in every organisation it belongs to.
  - **Due dates:**
    - at 08:00 Thailand time on the due date, assignees of unfinished Tickets are told the Task is due today
    - 30 minutes before the due time they are told again if their Ticket is still not done
  - **Keeping:** notifications are kept 30 days, then removed.
  - **Isolation:** a person sees only their own notifications for the chosen organisation, plus their invitations.
- **Tasks (modified):** reminders.
  - The Requester reminds the assignee while the Ticket waits for estimate.
  - The Requester reminds the head while it waits for head approval.
  - The same Ticket can be reminded again only after 24 hours.
  - `task.ticket-changed.v1` gains the Requester, the person asked to take a transfer, the Task title and whether all work is done, as additive fields.

## Coverage of the requirement

### REQ-008 v3
| Item | Covered by (capability: requirement → scenario) |
| --- | --- |
| BR-1 web only | notifications: Notification bell (no other channel) |
| BR-2 per organisation; invitations per account | notifications: Isolation of notifications → AC-8; Other events → AC-13 |
| BR-3 Ticket steps like Todo | notifications: Work reaching someone → AC-1 to AC-4 |
| BR-4 cancelled Tickets, also by project close | notifications: Cancelled Tickets → AC-5 |
| BR-5 not for one's own step | notifications: Work reaching someone → AC-6 |
| BR-6 roles, positions, invitations | notifications: Other events → AC-12, AC-13 |
| BR-6a due dates | notifications: Due dates → AC-14 |
| BR-7, BR-8 reminders, 24 hours | tasks: Reminding → AC-9, AC-10 |
| BR-9 to BR-11 bell, content, read and read all | notifications: Notification bell → AC-1, AC-7 |
| BR-12 live without reloading | notifications: Live updates → AC-11 |
| BR-13 kept 30 days; delete own | notifications: Keeping and deleting → AC-15 |
| BR-14 text in the chosen language | notifications: Notification bell → AC-1 |
| AC-1 … AC-15 | one scenario each, marked `Source: REQ-008 AC-n` |

## Impact
- **api/:**
  - new module `notifications`: a `Notification` table under RLS, event subscribers, routes, a live stream and the 30-day clean-up
  - `tasks`:
    - a remind route with `Ticket.lastRemindedAt`
    - the due-date job, with a `TaskDueReminder` table so each reminder is sent once
    - extra fields on `task.ticket-changed.v1`
  - `organizations`:
    - events `organization.member-roles-changed.v1` and `organization.invitation-created.v1`
    - `activeExecutives` in `contracts.ts`
  - `projects`: event `project.positions-changed.v1`
  - `accounts`: existing `userIdByEmail` for invitations
  - additive migration
- **web/:**
  - bell with count and list in the top bar
  - a live connection to the stream
  - Remind buttons on Ticket cards
- **e2e/:** `req-008-notifications.spec.ts` with a test plan, written per AC, run at final verification (CLAUDE.md G4)

## Out of scope (from the requirement)
- Email, SMS or mobile push (D6)
- The overload warning when choosing people (done in REQ-007)

Approved-by: Tarathep Siriuthen (SA, Tech lead) 2026-11-24
