# Design: REQ-008 web notifications

Choices marked **(proposal)** are not dictated by the requirement. The tech lead accepts or changes them at G2; the SA answers the questions at the end.

**G2 review, 2026-11-24:** approved as proposed. The tech lead accepted T1–T5, including Server-Sent Events for live updates, and the SA accepted S1–S3 as proposed (see the end of this file).

## Modules
- **`notifications` (new module)** owns the `Notification` table, decides who is notified, serves the bell routes and the live stream, and removes old rows. **(proposal T1)** A module of its own: every other module reaches it only through events, so it never reads their tables.
- **Events it subscribes to:**

  | Event | Published by | Notifies |
  | --- | --- | --- |
  | `task.ticket-changed.v1` | `tasks` (exists; additive fields) | whoever's turn the new step is (BR-3); the Requester when `taskAllDone` |
  | `task.ticket-cancelled.v1` | `tasks` (exists) | the assignee (BR-4) |
  | `task.reminded.v1` (new) | `tasks` | the assignee, or the head or executives (BR-7, BR-8) |
  | `task.due-reminder.v1` (new) | `tasks` (due-date job) | the assignees of unfinished Tickets (BR-6a) |
  | `organization.member-roles-changed.v1` (new) | `organizations` | that member (BR-6) |
  | `organization.invitation-created.v1` (new) | `organizations` | the invited account if one exists (BR-6) |
  | `project.positions-changed.v1` (new) | `projects` | people added to or removed from owner, manager, senior (BR-6) |

- **Fields added to `task.ticket-changed.v1`** (additive, so consumers of v1 keep working): `requesterUserId`, `transferToUserId`, `taskTitle`, `taskAllDone`.
- **Lookups from `notifications`:**
  - `organizations/contracts.ts`: `headOfMember` (exists) and `activeExecutives(tx, orgId)` (new), to notify the head now (REQ-005 BR-12)
  - `accounts/contracts.ts`: `userIdByEmail` (exists), for invitations
- **Turn rules are not duplicated (proposal T2).** The step decides who is notified, through `turnOf` from the tasks domain. That function is exported from `tasks/contracts.ts` as a pure function, so Todo and notifications cannot drift apart.

## Data (additive migration)

| Table | Columns | Notes |
| --- | --- | --- |
| `Notification` (new) | `id`, `organizationId?`, `userId`, `type`, `data` json, `actorUserId?`, `createdAt`, `readAt?` | `organizationId` is null only for invitations (BR-2). `type`: `TICKET_STEP`, `TICKET_CANCELLED`, `REMINDER`, `DUE_TODAY`, `DUE_SOON`, `ROLES_CHANGED`, `POSITION_CHANGED`, `INVITED`. `data` holds ids and the words to show (Task title, project code, step, organisation name); the web renders the sentence in the user's language (BR-14). Index on `(userId, organizationId, createdAt desc)`. |
| `Ticket` | `lastRemindedAt?` | 24-hour limit (BR-7) |
| `TaskDueReminder` (new) | `taskId`, `organizationId`, `kind` (`DUE_TODAY`, `DUE_SOON`), `dueAt`, `sentAt` | Primary key `(taskId, kind, dueAt)`: each reminder is sent once per due date; a changed due date gets new reminders |

- **Row-level security on `Notification` (proposal T3).** The policy allows a row when both of these hold:
  - `userId = app.user_id`
  - `organizationId = app.org_id`, or `organizationId IS NULL` (invitations, which follow the account into every organisation)

  The event handlers write as the system, inside `onceFor`, bound to the event's organisation. An invitation is written with `organizationId` null, through a policy that allows inserts with a null organisation only from the handler's role setting.
- **`TaskDueReminder`** has the usual `organizationId` policy under FORCE RLS.
- **Retention:** a daily job deletes rows older than 30 days. Reads also filter `createdAt > now − 30 days`, so a late clean-up never shows old rows (BR-13).

## Live updates: Server-Sent Events (proposal T4, answers R29-Q5 "say which method")
- **`GET /notifications/stream`** keeps an HTTP response open and writes an event (`data: {...}`) whenever a notification is created for the caller, plus a comment line every 25 seconds to keep proxies from closing it.
- **Why SSE and not WebSockets:**
  - the flow is one way, server to browser
  - SSE is plain HTTP, works through the dev proxy and Hapi without a new library, and the browser reconnects by itself
- **Why not polling:** a 30-second poll would not count as "without reloading, at once", and it costs a request per user every few seconds.
- **Login:** the browser's `EventSource` cannot send an `Authorization` header. The web app therefore reads the stream with `fetch` and a `ReadableStream`, sending the same Bearer token as every other call. This keeps the token out of URLs and logs.
- **Inside the API:** after a handler commits a notification, an in-process emitter (`notifications/live.ts`) pushes it to the open streams of that user and organisation.
- **Limit:** with more than one API process, a process only reaches its own streams. That is fine for this single-process deployment. A shared channel (PostgreSQL `LISTEN/NOTIFY`) can replace the emitter later without changing the API.
- **Missed events:** when the stream reconnects, the web reloads the count and the list, so nothing is missed.

## Due-date job (proposal T5)
- **Where:** the `tasks` module runs a job every minute, started like the outbox dispatcher. It has no new dependency.
- **`DUE_TODAY`:** at or after 08:00 Asia/Bangkok on the due date, for every Task due that day with unfinished Tickets, it inserts `TaskDueReminder(kind DUE_TODAY)`. If the insert succeeds, it publishes `task.due-reminder.v1` with the assignees of unfinished Tickets.
- **`DUE_SOON`:** when `dueAt − 30 min ≤ now < dueAt`, it does the same with `kind DUE_SOON` for Tickets still not done.
- **Once only:** the primary key makes every reminder go out once, even with two processes or a restart. A Task created after 08:00 on its due date still gets `DUE_TODAY` at the next run.

## API
| Route | Who | Notes |
| --- | --- | --- |
| `GET /notifications?before=` | active member | newest first, 30 per page, within 30 days, with `unread` count |
| `POST /notifications/{id}/read` | owner | |
| `POST /notifications/read-all` | owner | the chosen organisation's and the invitations |
| `DELETE /notifications/{id}` | owner | BR-13 |
| `GET /notifications/stream` | active member | SSE, see above |
| `POST /tickets/{id}/remind` | Requester | waiting for estimate (assignee) or waiting for head approval (head); 409 `REMIND_TOO_SOON` within 24 h of the last reminder |

## Concurrency and duplicates
- **Each event is handled once:** `onceFor(eventId, consumer)` already guarantees it, so a redelivered event cannot notify twice.
- **Reminders:** a compare-and-set on `lastRemindedAt` (`WHERE lastRemindedAt IS NULL OR lastRemindedAt < now − 24h`). Two clicks give one reminder and one 409.
- **Due reminders:** the primary key on `TaskDueReminder`.
- **Read all and delete** touch only the caller's rows, so they cannot race with anyone else.

## Web
- **Top bar:** a bell button with an unread badge. It opens a panel listing notifications with an icon per type, a sentence in the chosen language, the time, and an unread dot. It has "read all" and a delete button per row.
- **Opening a notification** marks it read and navigates to its Task. For roles and positions it goes to the member or project page; for an invitation, to the choose-organisation page.
- **Live service** (`core/notifications.service.ts`):
  - opens the stream after an organisation is chosen and reopens it when the organisation changes
  - backs off and retries on errors
  - reloads the list on reconnect
- **Ticket card:** a "Remind" button for the Requester when the step allows it, disabled with the time of the next allowed reminder after one.

## Questions for the SA
| # | Question | Proposal |
| --- | --- | --- |
| S1 | Does the Requester get a notification for every step of every Ticket, or only for steps that are their turn? | Only their turn, like Todo (BR-3); Follow up covers the rest |
| S2 | When a project is closed and many Tickets are cancelled, one notification per Ticket or one per Task? | One per Ticket, as the requirement says per Ticket |
| S3 | A due date on a Task with no unfinished Ticket (all done or cancelled) | No reminder |

## Decisions at G2 review (2026-11-24)
| # | Question | Decision |
| --- | --- | --- |
| T1–T5 | Technical proposals in this file | All accepted by the tech lead, including Server-Sent Events (T4) and the per-minute due-date job (T5) |
| S1 | Which steps notify the Requester | As proposed: only their turn, like Todo |
| S2 | Project close with many Tickets | As proposed: one notification per Ticket |
| S3 | Due date with no unfinished Ticket | As proposed: no reminder |
