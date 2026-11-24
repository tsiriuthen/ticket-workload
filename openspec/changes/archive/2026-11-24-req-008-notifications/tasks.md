# Tasks: req-008-notifications

Do not start before `proposal.md` has `Approved-by:` filled in (G2).

## 1. api/
- [x] 1.1 Migration (additive):
  - `Notification` with the RLS in design T3
  - `Ticket.lastRemindedAt`
  - `TaskDueReminder` with RLS
- [x] 1.2 Events:
  - additive fields on `task.ticket-changed.v1`
  - `task.reminded.v1`, `task.due-reminder.v1`
  - `organization.member-roles-changed.v1`, `organization.invitation-created.v1`
  - `project.positions-changed.v1`
  - `activeExecutives` and `turnOf` in contracts
- [x] 1.3 `notifications` module:
  - subscribers that decide recipients (skip the actor)
  - routes: list, read, read all, delete
  - `live.ts` emitter and `GET /notifications/stream` (SSE)
  - 30-day clean-up
- [x] 1.4 `tasks`:
  - `POST /tickets/{id}/remind` with the 24-hour compare-and-set
  - the due-date job (every minute, 08:00 Asia/Bangkok and 30 minutes before)
- [x] 1.5 Unit tests for the recipient rules and the due-date times, tagged `[REQ-008][AC-n]`
- [x] 1.6 Database tests:
  - REQ-008 AC-1 to AC-15 the API can show; live stream (AC-11) through an injected request
  - redelivered events; double reminders; two due-date runs
- [x] 1.7 Architecture test passes; CI green on `develop` (G3)

## 2. web/
- [x] 2.1 Bell with unread badge and panel (list, read, read all, delete), opening the related page
- [x] 2.2 `core/notifications.service.ts`: fetch-based SSE reader with the Bearer token, reconnect and reload
- [x] 2.3 Remind buttons on Ticket cards
- [x] 2.4 Thai and English sentences for every notification type; `src/styles/notifications.css`; templates in `.html` files

## 3. e2e (written per AC, run at final verification: CLAUDE.md G4)
- [x] 3.1 Test plan `e2e/specs/req-008-notifications.md` mapping AC-1 to AC-15
- [x] 3.2 `e2e/tests/req-008-notifications.spec.ts`, one test per AC tagged `@REQ-008 @AC-n` (AC-14 and AC-15 checked through the API or the DB tests where time cannot be moved)
- [x] 3.3 Add the REQ-008 section to `docs/traceability.md`
