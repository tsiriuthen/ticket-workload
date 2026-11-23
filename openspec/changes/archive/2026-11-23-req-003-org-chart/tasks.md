# Tasks: req-003-org-chart

Do not start before `proposal.md` has `Approved-by:` filled in (G2).

## 1. api/
- [x] 1.1 Migration (REQ-003, additive):
  - `Team` table with RLS `team_current_org` and a unique `(organizationId, headUserId)`
  - `Membership.teamId`, `reportsToUserId`, `hoursPerDay` (default 8, CHECK 1–24)
  - `Invitation.teamId`
- [x] 1.2 Domain `organizations/domain/org-chart.ts`: `headOf`, `canDeleteTeam`, `wouldCreateCycle`, `placeHead`, `canLeaveOrBeInactive`, `validHours`
- [x] 1.3 Unit tests:
  - [REQ-003][AC-3] delete only empty
  - [REQ-003][AC-4] head moves to the parent
  - [REQ-003][AC-5] one team per head
  - [REQ-003][AC-7] top-level head reports to executives
  - [REQ-003][AC-8] head stays until replaced
  - [REQ-003][AC-9] no team → inviter
  - [REQ-003][AC-13] hours 1–24 integers
  - cycle prevention
- [x] 1.4 Routes: `GET /org-chart`, `POST /teams`, `PATCH /teams/{id}`, `PUT /teams/{id}/head`, `DELETE /teams/{id}`, `PUT /members/{userId}/team`, `PUT /members/{userId}/hours`; every tree change under the per-organisation advisory lock
- [x] 1.5 REQ-002 changes:
  - accept sets team and inviter
  - inactivate refused for heads, otherwise clears the team
  - activate clears the team and records the reactivator
  - heads may invite into their team with the employee role only
- [x] 1.6 Database tests:
  - [REQ-003][AC-1] to [AC-15] through the routes
  - concurrency: two moves that would form a cycle; the same person made head of two teams at once
  - RLS: teams of A invisible under B
- [x] 1.7 `npm test`, `npm run typecheck` and `npm run test:db` green, including REQ-001 and REQ-002

## 2. web/
- [x] 2.1 OrgChart page: tree of teams with head and members, and a "No team yet" section with each person's head; nav link
- [x] 2.2 For admins and executives on the OrgChart page: create a team (with head), rename, move, change head, delete, and move members, with errors shown
- [x] 2.3 Members page: hours per day column, editable by admins and executives; invite form also for heads (employee role only, joins their team)
- [x] 2.4 Thai and English text for all new screens and errors, and `npm run build` green

## 3. e2e
- [x] 3.1 Test plan `e2e/specs/req-003-org-chart.md` from the scenarios
- [x] 3.2 `e2e/tests/req-003-org-chart.spec.ts`, one test per AC tagged `@REQ-003 @AC-n`
- [x] 3.3 Run `npx playwright test`: REQ-003 all green, REQ-001 and REQ-002 still green (G4)
- [x] 3.4 Add the REQ-003 section to `docs/traceability.md`
