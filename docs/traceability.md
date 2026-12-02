# Traceability

One section per requirement. "Result" records what was actually run; "not run" is never read as a pass.

## Final verification before release (e2e), 2026-11-29

Run on Windows with PostgreSQL 16, the API (`npm run dev`) on 3100 and the web app (`npm start`) on 4300, Playwright 1.65.1 on Chromium, one worker. Branch `test/e2e-release-verification`.

| REQ | Tests | Passed |
| --- | --- | --- |
| REQ-001 | 19 | 19 |
| REQ-002 | 19 | 19 |
| REQ-003 | 15 | 15 |
| REQ-004 | 17 | 17 |
| REQ-005 | 24 | 24 |
| REQ-006 | 18 | 18 |
| REQ-007 | 13 | 13 |
| REQ-008 | 14 | 14 |
| **Total** | **139** | **139** |

How it was run:
- **Result of record:** every test run on its own (`npx playwright test <file>:<line>`), one after another: 139 passed, 0 failed, about 29 minutes.
- **Full-suite runs in one process** (`npx playwright test`), on the way there:
  - 2026-11-27, before fixes: 114 passed, 25 failed
  - after fixes: 137, then 138, then 137 passed
  - the last run's 2 failures (REQ-005 AC-23, REQ-007 AC-5) were timeouts on page loads; both passed in the runs before and on their own
- **Open item:** no single full-suite run has passed all 139 yet. Late in a long run, some page loads get slow and a test times out, a different test each time. The team thinks the dev servers slow down during long runs *(สรุปของทีม)*, but that is not proven. The API log showed only `read ECONNRESET` from browsers closing connections, no app errors.

Test fixes made during this verification. No assertion was weakened and no app code changed:
- **Todo landing page (REQ-005 design T7):** REQ-001 AC-10, AC-16, AC-17 and REQ-002 AC-11 now open `/status`, where the heading and the trial figures are, and wait for the reload that switching organisation does.
- **REQ-004:**
  - AC-7 picks several people in one multi-select without closing it in between
  - AC-12 looks only at the tab that is shown, because PrimeNG keeps hidden tab rows in the page
  - AC-17 expects 6 history lines, because the spec's "Project history" also records the position change the test makes
- **REQ-005 AC-22:** marked `test.slow()`, since it makes about 30 page loads.
- **REQ-006 AC-7:** waits for the add-Tickets request to answer before reading the Tickets.
- **REQ-007 AC-9:** closes the list with Escape, and picks the assignees before typing, because the dialog resets its form when it opens.
- **REQ-008 AC-3:** waits for the submit item itself, because the Requester also has the earlier "estimated" item for the same Task.

## REQ-001 account sign-up, login and organisation creation with a trial

- Requirement: [REQ-001](../requirements/REQ-001-org-signup/requirement.md), signed by the BA on 2026-11-23 (G1)
- Change: [`req-001-account-org-signup`](../openspec/changes/archive/2026-11-23-req-001-account-org-signup/proposal.md), approved by the SA and tech lead on 2026-11-23 (G2)
- Gate: **G5 archived** on 2026-11-23. Current behaviour is in `openspec/specs/` (accounts, organizations, trial)

Code paths are relative to `api/src/modules/` and `web/src/app/`. "unit" means `api` unit tests (`npm test`) or `web` unit tests; "db" means `api` database tests (`npm run test:db`); "e2e" means `e2e/tests/req-001-account-org-signup.spec.ts`.

| AC | Spec (capability › scenario) | Code | Unit / db test | E2E test | Result |
| --- | --- | --- | --- | --- | --- |
| AC-1 | accounts › Visitor signs up and lands on the no-organisation screen | `accounts/accounts.routes.ts` POST /accounts · `accounts/domain/sign-up.ts` · `pages/signup.component.ts` | unit `[AC-1]` sign-up.test.ts | `@AC-1` | unit pass · e2e pass |
| AC-2 | accounts › Password checklist updates on every keystroke | `accounts/domain/password-rules.ts` · `core/password-rules.ts` · signup checklist | unit `[AC-2]` api + web | `@AC-2` | unit pass · e2e pass |
| AC-3 | accounts › Password with a non-English letter or a space is rejected | `password-rules.ts` (U+0021..U+007E) · `sign-up.ts` | unit `[AC-3]` api + web | `@AC-3` | unit pass · e2e pass |
| AC-4 | accounts › Phone number is validated for the chosen country code | `accounts/domain/phone.ts` (libphonenumber-js) · signup country select | unit `[AC-4]` phone.test.ts | `@AC-4` | unit pass · e2e pass |
| AC-5 | accounts › Sign-up without a required field or policy consent is rejected | `sign-up.ts` field codes · signup field errors | unit `[AC-5]` sign-up.test.ts | `@AC-5` | unit pass · e2e pass |
| AC-6 | accounts › Sign-up with an existing email is rejected | unique index `User.email` · `EMAIL_ALREADY_REGISTERED` | db `[AC-6]` | `@AC-6` | db pass · e2e pass |
| AC-7 | accounts › Wrong email or password shows one generic message | POST /session `LOGIN_FAILED` · `core/messages.ts` (client wording) | db `[AC-7]` | `@AC-7` | db pass · e2e pass |
| AC-8 | accounts › Fifth consecutive wrong password locks the account for 5 minutes | `accounts/domain/lockout.ts` · atomic increment in POST /session | unit `[AC-8]` lockout.test.ts · db `[AC-8]` (5-minute expiry) · db concurrency (parallel wrong passwords) | `@AC-8` (lock; expiry not testable in e2e) | unit pass · db pass · e2e pass |
| AC-9 | accounts › Successful login resets the failed-attempt counter | POST /session resets the count | unit `[AC-9]` · db `[AC-9]` | `@AC-9` | unit pass · db pass · e2e pass |
| AC-10 | organizations › User in two organisations must choose one and can switch | POST /session/organization · `requireOrg` · `core/http.ts` organizationGuard · org switcher | db `[AC-10]` | `@AC-10` | db pass · e2e pass |
| AC-11 | organizations › User without an organisation sees create or wait-for-invite | `NO_ORGANIZATION_CHOSEN` · `pages/no-organization.component.ts` | db `[AC-11]` | `@AC-11` | db pass · e2e pass |
| AC-12 | organizations › First organisation starts a 90-day trial with the chosen package from day 91 | POST /organizations · `subscriptions/contracts.ts` startSubscription · `subscriptions/domain/trial.ts` | unit `[AC-12]` trial.test.ts · db `[AC-12]` | `@AC-12` | unit pass · db pass · e2e pass |
| AC-13 | trial › Second organisation has no trial and its package starts at once | `TrialClaim` primary key · `timingFor(false)` | unit `[AC-13]` · db `[AC-13]` · db concurrency (one trial under a race) | `@AC-13` (also checks no payment fields, BR-19) | unit pass · db pass · e2e pass |
| AC-14 | organizations › Exact duplicate name rejected; case difference allowed · Spaces at the start and end are ignored (S2) | `organizations/domain/organization-input.ts` · unique index `Organization.name` | unit `[AC-14]` · db `[AC-14]` · db concurrency (same name twice) | `@AC-14` | unit pass · db pass · e2e pass |
| AC-15 | organizations › Data of another organisation cannot be read | RLS policies in migration `20261123000000_req001_accounts_orgs_trial` · `withOrg` · GET /organizations/{id} | db `[AC-15]` (API, direct queries, WITH CHECK on insert) | `@AC-15` (API) | db pass · e2e pass |
| AC-16 | trial › Trial status shows days left and the package for day 91 | `core/trial.ts` trialDaysLeft (display time zone, S1) · `pages/trial-status.component.ts` | unit `[AC-16]` web trial.test.ts (near-midnight case) · api trial.test.ts | `@AC-16` (browser clock +10 days) | unit pass · e2e pass |
| AC-17 | trial › Changing package during trial keeps the trial and moves the start to day 91 | PUT /subscription/package · `canChangePackage` | unit `[AC-17]` · db `[AC-17]` | `@AC-17` | unit pass · db pass · e2e pass |
| AC-18 | accounts › Sign-up, login and organisation screens switch between Thai and English | `core/messages.ts` · `core/i18n.service.ts` · language switch in `app.component.ts` | – (UI behaviour) | `@AC-18` | e2e pass |

Also checked:
- **BR-19 (no payment details):** no payment inputs on the create-organisation page (inside `@AC-13`), and the API has no payment fields.
- **Tenant isolation (CLAUDE.md rule 6):** `tw_app` is not a superuser and has no BYPASSRLS. Organization, Membership and Subscription have FORCE row-level security. With no organisation bound, 0 organisation rows are visible.
- **Module boundaries:** `architecture.test.ts` passes. `organizations` reaches `subscriptions` only through `contracts.ts` (design.md I2).
- **Migration drift:** `prisma migrate diff` shows no difference between the migrations and `schema.prisma`.

Results, run 2026-11-23 on Windows with PostgreSQL 16:
- `api` `npm test`: 35 tests, 0 failures. `npm run typecheck`: clean
- `api` `npm run test:db`: 13 tests, 0 failures
- `web` `npm test`: 5 tests, 0 failures. `npm run build`: green
- `e2e` `npx playwright test --grep @REQ-001`: 18 passed; with `--repeat-each=2`, 36 passed and 0 flaky
- `openspec validate --all --strict`: passed

Open items (do not block G4):
- **design.md I4:** should a locked account have its own message? Waiting for the BA.
- **Display time zone:** the browser's for now, until there is a time-zone setting (team inference).

## REQ-002 invite members, roles and inactive members

- Requirement: [REQ-002](../requirements/REQ-002-members-roles/requirement.md), signed by the BA on 2026-11-23 (G1)
- Change: [`req-002-members-roles`](../openspec/changes/archive/2026-11-23-req-002-members-roles/proposal.md), approved by the SA and tech lead on 2026-11-23 (G2)
- Gate: **G5 archived** on 2026-11-23. Current behaviour is in `openspec/specs/members` and `openspec/specs/organizations`

Code paths are relative to `api/src/modules/` and `web/src/app/`. "unit" is `organizations/domain/members.test.ts`; "db" is `api/src/db-tests/req-002.db-test.ts`; "e2e" is `e2e/tests/req-002-members-roles.spec.ts`.

| AC | Spec (members › …) | Code | Unit / db test | E2E test | Result |
| --- | --- | --- | --- | --- | --- |
| AC-1 | Inviting members › Admin invites by email with the default employee role | POST/GET /invitations · `pages/members.component.ts` invite form and pending list | db `[AC-1]` | `@AC-1` | db pass · e2e pass |
| AC-2 | Answering an invitation › New user signs up and accepts · organizations › Users without an organisation (modified) | GET /me/invitations, POST …/accept · `invitations-list.component.ts` on the welcome screen | db `[AC-2]` | `@AC-2` | db pass · e2e pass |
| AC-3 | Answering an invitation › Existing user sees it after logging in | RLS `invitation_own_email_read` · `withUser` sets `app.user_email` | db `[AC-3]` | `@AC-3` | db pass · e2e pass |
| AC-4 | Answering an invitation › Declined invitation gives no membership | POST …/decline | db `[AC-4]` | `@AC-4` | db pass · e2e pass |
| AC-5 | Invitation expiry › expires at 72 hours | `invitationExpiry`, `isExpired` · expiry checked with the database clock on accept | unit `[AC-5]` (71 h / 72 h) · db `[AC-5]` | `@AC-5` (72 h window and expiry shown; the server clock cannot move) | unit pass · db pass · e2e pass |
| AC-6 | Cancelling an invitation | DELETE /invitations/{id} · cancel button | db `[AC-6]` | `@AC-6` | db pass · e2e pass |
| AC-7 | Inviting members › Executive can invite; plain employee cannot | `requireManager` · `canManageMembers` · invite form only for managers | unit `[AC-7]` · db `[AC-7]` | `@AC-7` | unit pass · db pass · e2e pass |
| AC-8 | Repeated invitations › inviting an active member is refused | `decideInvite` → REFUSE_MEMBER · `ALREADY_MEMBER` | unit `[AC-8]` · db `[AC-8][AC-9]` | `@AC-8` | unit pass · db pass · e2e pass |
| AC-9 | Repeated invitations › inviting an inactive member is refused | `decideInvite` → REFUSE_INACTIVE · `MEMBER_INACTIVE_REACTIVATE` | unit `[AC-9]` · db `[AC-8][AC-9]` | `@AC-9` | unit pass · db pass · e2e pass |
| AC-10 | Repeated invitations › re-inviting replaces the pending invitation | `decideInvite` → REPLACE_PENDING · partial unique index on PENDING | unit `[AC-10]` · db `[AC-10]` · db concurrency (same email twice) | `@AC-10` | unit pass · db pass · e2e pass |
| AC-11 | Roles › added role takes effect on the next organisation choice | PATCH /members/{id}/roles · token carries roles (design T3) | db `[AC-11]` | `@AC-11` | db pass · e2e pass |
| AC-12 | Roles › executive can grant the admin role | `requireManager` on PATCH roles | db `[AC-12]` | `@AC-12` | db pass · e2e pass |
| AC-13 | Always an active admin › last active admin cannot lose the role or be made inactive | `leavesNoActiveAdmin` · `lockAdmins` (`FOR UPDATE`, design T5) · checkbox reset on refusal | unit `[AC-13]` · db `[AC-13]` · db concurrency (mutual removal) | `@AC-13` | unit pass · db pass · e2e pass |
| AC-14 | Always an active admin › one of two active admins can lose the role | same | unit `[AC-14]` · db `[AC-14]` | `@AC-14` | unit pass · db pass · e2e pass |
| AC-15 | Roles › employee role cannot be removed | `removesEmployee` · `EMPLOYEE_ROLE_REQUIRED` · disabled checkbox | unit `[AC-15]` · db `[AC-15]` | `@AC-15` | unit pass · db pass · e2e pass |
| AC-16 | Inactive members › inactive member stays listed and can do nothing | POST …/inactivate · `requireActiveMember` · `inactiveGuard` · `pages/inactive.component.ts` (S1) | db `[AC-16]` | `@AC-16` | db pass · e2e pass |
| AC-17 | Inactive members › reactivated member gets previous roles back | POST …/activate | db `[AC-17]` | `@AC-17` | db pass · e2e pass |
| AC-18 | Member list | GET /members · `accounts/contracts.ts` profilesOf (design T1) | db `[AC-18]` | `@AC-18` | db pass · e2e pass |
| AC-19 | Isolation of members and invitations | RLS `invitation_current_org`, `membership_current_org` · `withOrg` | db `[AC-19]` (API and direct queries; a stranger cannot answer) | `@AC-19` (API) | db pass · e2e pass |

Also checked:
- **Expand step (CLAUDE.md rule 8):** the migration only adds things; `Membership.role` is kept and maintained. `prisma migrate diff` shows no drift.
- **Module boundaries:** `organizations` reaches `accounts` only through `accounts/contracts.ts`; `architecture.test.ts` passes.
- **Regression:** all REQ-001 tests still pass (13 db, 18 e2e).
- **Race cases:** accept against cancel at the same time gives exactly one winner (db concurrency test).

Found and fixed during G4:
- **UI bug:** when removing the last admin was refused, the checkbox stayed unticked although the member was still admin. The members page now puts the box back on refusal (AC-13).
- **Test bug:** the AC-10 locator also matched the pending-list container. Only the locator was fixed; no assertion changed.

Results, run 2026-11-23 on Windows with PostgreSQL 16:
- `api` `npm test`: 45 tests, 0 failures. `npm run typecheck`: clean
- `api` `npm run test:db`: 34 tests, 0 failures (REQ-001 13 + REQ-002 21)
- `web` `npm test`: 5 tests, 0 failures. `npm run build`: green
- `e2e` `npx playwright test`: 37 passed (REQ-001 18 + REQ-002 19); with `--repeat-each=2`, 74 passed and 0 flaky
- `openspec validate --all --strict`: passed

Open items (do not block G4):
- **Contract step:** a later change drops `Membership.role` (design, Data).
- **Inactive members' past work:** that page comes with REQ-005/006 (BR-17).
- **PDPA:** every member sees every member's email and phone (R9-Q11); check with OQ-4 before launch.

## REQ-003 OrgChart, team heads and working hours per day

- Requirement: [REQ-003](../requirements/REQ-003-org-chart/requirement.md), signed by the BA on 2026-11-23 (G1)
- Change: [`req-003-org-chart`](../openspec/changes/archive/2026-11-23-req-003-org-chart/proposal.md), approved by the SA and tech lead on 2026-11-23 (G2)
- Gate: **G5 archived** on 2026-11-23. Current behaviour is in `openspec/specs/org-chart` and `openspec/specs/members`

Code paths are relative to `api/src/modules/` and `web/src/app/`. "unit" is `organizations/domain/org-chart.test.ts`; "db" is `api/src/db-tests/req-003.db-test.ts`; "e2e" is `e2e/tests/req-003-org-chart.spec.ts`. Routes are in `organizations/org-chart.routes.ts` unless noted; the page is `pages/org-chart.component.ts`.

| AC | Spec (org-chart › …) | Code | Unit / db test | E2E test | Result |
| --- | --- | --- | --- | --- | --- |
| AC-1 | Teams › Admin or executive creates a team and a sub-team, each with a head | POST /teams · create form | db `[AC-1]` | `@AC-1` | db pass · e2e pass |
| AC-2 | Teams › Employees cannot create teams; a team needs a head | `requireManager` · Joi `headUserId` required · form check | db `[AC-2]` | `@AC-2` | db pass · e2e pass |
| AC-3 | Teams › A team with members or sub-teams cannot be deleted | DELETE /teams/{id} · `canDeleteTeam` · `TEAM_NOT_EMPTY` | unit `[AC-3]` · db `[AC-3]` | `@AC-3` | unit pass · db pass · e2e pass |
| AC-4 | Team heads › New head from another team moves to the parent team | PUT /teams/{id}/head · `placeHead` | unit `[AC-4]` · db `[AC-4]` | `@AC-4` | unit pass · db pass · e2e pass |
| AC-5 | Team heads › A person can head only one team | `placeHead` · unique `(organizationId, headUserId)` · per-organisation advisory lock | unit `[AC-5]` · db `[AC-5]` · db concurrency (same head for two teams) | `@AC-5` | unit pass · db pass · e2e pass |
| AC-6 | Team heads › Changing the head keeps the old head in the parent team | PUT /teams/{id}/head | db `[AC-6]` | `@AC-6` | db pass · e2e pass |
| AC-7 | Who reports to whom › Top-level head reports to the executives | `headOf` → EXECUTIVES · "No team yet" section (S2) | unit `[AC-7]` · db `[AC-7]` | `@AC-7` | unit pass · db pass · e2e pass |
| AC-8 | Heads stay until replaced | `canBeInactive` in `members.routes.ts` changeMember · `canMoveMember` · `HEAD_MUST_BE_REPLACED` | unit `[AC-8]` · db `[AC-8]` | `@AC-8` | unit pass · db pass · e2e pass |
| AC-9 | Who reports to whom › No team → inviter until placed | accept sets `reportsToUserId` (`members.routes.ts`) · `headOf` | unit `[AC-9]` · db `[AC-9]` | `@AC-9` | unit pass · db pass · e2e pass |
| AC-10 | Team membership › Moving a member changes their head | PUT /members/{userId}/team | db `[AC-10]` | `@AC-10` | db pass · e2e pass |
| AC-11 | members › Inviting members (modified) › A head invites into their team, employee only | POST /invitations for heads, `Invitation.teamId` (`members.routes.ts`) · head invite form on Members | db `[AC-11]` | `@AC-11` | db pass · e2e pass |
| AC-12 | Inactive members leave their team | inactivate clears `teamId`; activate sets `reportsToUserId` = actor (`members.routes.ts`) | db `[AC-12]` | `@AC-12` | db pass · e2e pass |
| AC-13 | Working hours per day | PUT /members/{userId}/hours · `validHours` · CHECK 1–24 in the migration · hours column on Members | unit `[AC-13]` · db `[AC-13]` (API and database) | `@AC-13` | unit pass · db pass · e2e pass |
| AC-14 | Chart for everyone | GET /org-chart (`requireActiveMember`) · page without controls for employees | db `[AC-14]` | `@AC-14` | db pass · e2e pass |
| AC-15 | Isolation of the chart | RLS `team_current_org` · `withOrg` | db `[AC-15]` (API and direct queries, insert refused) | `@AC-15` (API) | db pass · e2e pass |

Also checked:
- **Expand step (CLAUDE.md rule 8):** the migration only adds things; `prisma migrate diff` shows no drift.
- **Cycles:** a team cannot move under itself or a sub-team (`wouldCreateCycle`, unit and db), also when two moves race (db concurrency).
- **S1:** moving a team moves its head to the new parent team, or to no team at the top level (db).
- **Regression:** REQ-001 and REQ-002 still pass (34 db, 37 e2e).

Found and fixed during G4:
- **Test bugs only:** the AC-1 test picked form options by id although the form uses Angular `ngValue`, so it now picks by label; the AC-6 test looked for "Sales North" anywhere in the row, which the move dropdown also contains, so it now looks for the head badge text. No assertion was weakened and no app code changed.

## REQ-004 projects, positions and the organisation code (with REQ-001 v5)

- Requirements: [REQ-004](../requirements/REQ-004-projects/requirement.md) v6 and [REQ-001](../requirements/REQ-001-org-signup/requirement.md) v5, signed and re-signed by the BA on 2026-11-23 (G1)
- Change: [`req-004-projects`](../openspec/changes/archive/2026-11-23-req-004-projects/proposal.md), approved by the SA and tech lead on 2026-11-23 (G2)
- Built: PR [Corp-T/ticket-workload#3](https://github.com/Corp-T/ticket-workload/pull/3), CI green on `api` (unit and DB tests on a fresh database) and `specs`; web build green locally (CI has no web job yet)
- Gate: **G5 archived** on 2026-11-23. Current behaviour is in `openspec/specs/projects` and `openspec/specs/organizations`. G4 was met under CLAUDE.md G4: every AC has a tagged Playwright test and a plan entry in [`e2e/specs/req-004-projects.md`](../e2e/specs/req-004-projects.md); the e2e suite passed at the final verification on 2026-11-29 (see the top of this file).

Code paths are relative to `api/src/modules/` and `web/src/app/`. "unit" is `projects/domain/projects.test.ts` (and `organizations/domain/organization-input.test.ts` for the code); "db" is `api/src/db-tests/req-004.db-test.ts` (and `req-001.db-test.ts` for REQ-001 v5); "e2e" is `e2e/tests/req-004-projects.spec.ts`. Routes are in `projects/projects.routes.ts` unless noted; pages are `pages/projects.component.*` and `pages/project-detail.component.*`.

| AC | Spec (projects › …) | Code | Unit / db test | E2E test | Result |
| --- | --- | --- | --- | --- | --- |
| AC-1 | Creating a project › starts in development with a generated code | POST /projects · `nextGeneratedCode` (locked counter) · create dialog | unit `[AC-1]` · db `[AC-1]` | `@AC-1` | unit pass · db pass · e2e pass |
| AC-2 | Creating a project › admin can, employee cannot | `canCreateProject` · New project button for managers only | unit `[AC-2]` · db `[AC-2]` | `@AC-2` | unit pass · db pass · e2e pass |
| AC-3 | Creating a project › name, start date and owner required | `checkFields` · field errors in the dialog | unit `[AC-3]` (dates) · db `[AC-3]` | `@AC-3` | unit pass · db pass · e2e pass |
| AC-4 | Project names and codes › unique in the organisation | `assertFree` (I2) · unique `(organizationId, name)` and `(organizationId, code)` | unit `[AC-4]` · db `[AC-4][AC-5]` · db concurrency (same name) | `@AC-4` | unit pass · db pass · e2e pass |
| AC-5 | Project names and codes › code changed to an unused value | PATCH /projects/{id} · edit dialog | db `[AC-4][AC-5]` | `@AC-5` | db pass · e2e pass |
| AC-6 | Editing project details › creator, owner, admin only | `projectRights.editDetails` · Edit button by rights | unit `[AC-6]` · db `[AC-6]` | `@AC-6` | unit pass · db pass · e2e pass |
| AC-7 | Project positions › one owner, many managers and seniors | PUT …/owner, PUT …/positions · positions dialog | db `[AC-7]` | `@AC-7` | db pass · e2e pass |
| AC-8 | Seeing projects › every member sees all non-archived | GET /projects | db `[AC-8]` | `@AC-8` | db pass · e2e pass |
| AC-9 | Inactive members leave positions › warning until a new owner | event `organization.member-inactivated.v1` (`organizations/members.routes.ts`) · subscriber in `projects/index.ts` · read-time filter (T2) · warning tags | db `[AC-9]` (before and after delivery) | `@AC-9` | db pass · e2e pass |
| AC-10 | Project statuses › manager changes status, history records it | POST …/status · `projectRights.changeStatus` · history list | unit `[AC-10]` · db `[AC-10]` | `@AC-10` | unit pass · db pass · e2e pass |
| AC-11 | Project statuses › Reopen → in development | `nextStatus` | unit `[AC-11][AC-17]` · db `[AC-11][AC-17]` | `@AC-11` | unit pass · db pass · e2e pass |
| AC-12 | Archiving projects › only closed; archive list; restore | POST …/archive, …/restore · `canArchive` · Archive tab | unit `[AC-12]` · db `[AC-12]` | `@AC-12` | unit pass · db pass · e2e pass |
| AC-13 | Isolation of projects | RLS on Project, ProjectPosition, ProjectHistory, ProjectCodeCounter · `withOrg` | db `[AC-13]` (API, direct reads and a refused insert) | `@AC-13` (API) | db pass · e2e pass |
| AC-14 | Generated project codes › restart after the organisation code changes | counter keyed by organisation code and year · PATCH /organization/code (`organizations`) | unit `[AC-14]` · db `[AC-14]` · db concurrency (6 at once) | `@AC-14` | unit pass · db pass · e2e pass |
| AC-15 | organizations › Organisation code (3–5 letters) | `normaliseOrganizationCode` (I1) · Organisation settings page | unit REQ-001 `[AC-19]` · db `[AC-15]` | `@AC-15` | unit pass · db pass · e2e pass |
| AC-16 | Generated project codes › year from the start date | `startYear`, `generatedCode`; typed codes skipped | unit `[AC-16]` · db `[AC-16]` | `@AC-16` | unit pass · db pass · e2e pass |
| AC-17 | Project statuses › Publish, Hold, Close, Reopen | `nextStatus` · status buttons | unit `[AC-11][AC-17]` · db `[AC-11][AC-17]` | `@AC-17` | unit pass · db pass · e2e pass |

### REQ-001 v5 rows (organisation code)

| AC | Spec (organizations › …) | Code | Unit / db test | E2E test | Result |
| --- | --- | --- | --- | --- | --- |
| AC-12 | Creating an organisation (modified) › with an organisation code | POST /organizations (`organizations.routes.ts`) · code field in `create-organization.component.html` | db `[AC-12][AC-13]` | `@AC-12` (updated) | db pass · e2e pass |
| AC-14 | Organisation names (modified) › name and code pair | unique `(name, code)` · `ORGANIZATION_NAME_CODE_TAKEN` | db `[AC-14]` | `@AC-14` (rewritten) | db pass · e2e pass |
| AC-19 | Organisation code (added) › 3–5 English letters, capitals | `normaliseOrganizationCode` · CHECK `^[A-Z]{3,5}$` | unit `[AC-19]` · db `[AC-19]` | `@AC-19` (new) | unit pass · db pass · e2e pass |

Also checked:
- **Migration:** additive apart from the old unique index on organisation names (T4, approved). Existing sample organisations got codes (T3). `prisma migrate diff` shows no drift; CI applied all migrations to a fresh database.
- **Module boundaries:** `projects` reaches `organizations` and `accounts` only through their `contracts.ts`; the architecture test passes.
- **Regression:** REQ-001 to REQ-003 DB tests still pass (53 of the 70 DB tests).
- **Not covered yet:** BR-14a and BR-16 (new Tasks blocked in on-hold or closed projects; closing open Tasks) are enforced in REQ-005 (see REQ-005 AC-4 and AC-19 below).

## REQ-005 Tasks and Tickets: opening work, estimates and two-step approval

- Requirement: [REQ-005](../requirements/REQ-005-tasks-tickets/requirement.md) v4, signed by the BA on 2026-11-24 (G1)
- Change: [`req-005-tasks-tickets`](../openspec/changes/archive/2026-11-24-req-005-tasks-tickets/proposal.md), approved by the SA and tech lead on 2026-11-24 (G2)
- Built: commit `a64cb80`, merged into `develop` as `a3b1b4f` without a pull request, at the user's request. CI on `develop` is green (run 45255146532: `api` unit and DB tests on a fresh database, and `specs`). The web build is green locally; CI has no web job.
- Gate: **G5 archived** on 2026-11-24. Current behaviour is in `openspec/specs/tasks` and `openspec/specs/projects`. G4 was met under CLAUDE.md G4. Every AC has a tagged Playwright test and a plan entry in [`e2e/specs/req-005-tasks-tickets.md`](../e2e/specs/req-005-tasks-tickets.md). The e2e suite of 24 tests passed at the final verification on 2026-11-29 (see the top of this file).

Code paths are relative to `api/src/modules/` and `web/src/app/`.
- **Tests:**
  - "unit" is `tasks/domain/tasks.test.ts`
  - "db" is `api/src/db-tests/req-005.db-test.ts`
  - "e2e" is `e2e/tests/req-005-tasks-tickets.spec.ts`
- **Code:**
  - routes are in `tasks/tasks.routes.ts` unless noted
  - pages are `pages/task-list.component.*`, `pages/task-detail.component.*` and `pages/new-task-dialog.component.*`

| AC | Spec (tasks › …) | Code | Unit / db test | E2E test | Result |
| --- | --- | --- | --- | --- | --- |
| AC-1 | Opening a Task › an employee opens a Task for two assignees | POST /tasks · `checkTaskFields` (default priority) · New task dialog | unit `[AC-1]` · db `[AC-1]` | `@AC-1` | unit pass · db pass · e2e pass |
| AC-2 | Task fields › title and details required | `checkTaskFields` · field errors in the dialog | unit `[AC-2]` · db `[AC-2]` | `@AC-2` | unit pass · db pass · e2e pass |
| AC-3 | Task fields › due date in the future | `validDue` · datetime-local in the dialog | unit `[AC-3]` · db `[AC-3]` | `@AC-3` | unit pass · db pass · e2e pass |
| AC-4 | Opening a Task › on hold or closed refuses | `projectForTasks().opensTasks` (`projects/contracts.ts`) · no New task button | db `[AC-4]` | `@AC-4` | db pass · e2e pass |
| AC-5 | Opening a Task › Requester or inactive member not an assignee | `checkAssignees` · `activeMemberIds` · dialog leaves out the caller | unit `[AC-5]` · db `[AC-5]` | `@AC-5` | unit pass · db pass · e2e pass |
| AC-6 | Editing a Task and revisions › before anyone estimates, not after | PATCH /tasks/{id} · `canEditTask` (`everEstimated`, I5) · Task row lock | unit `[AC-6]` · db `[AC-6]` · db concurrency (edit and estimate at once) | `@AC-6` | unit pass · db pass · e2e pass |
| AC-7 | Estimating › estimate accepts; invalid refused | `estimateMinutes` · POST /tickets/{id}/estimate | unit `[AC-7]` · db `[AC-7]` | `@AC-7` | unit pass · db pass · e2e pass |
| AC-8 | Estimating › reject needs a reason | `transition` REJECT · reject dialog | unit `[AC-8]` · db `[AC-8]` | `@AC-8` | unit pass · db pass · e2e pass |
| AC-9 | Requester approves the time › Hold and back | DECLINE_TIME, ESTIMATE from HOLD (S4) | unit `[AC-9]` · db `[AC-9]` | `@AC-9` | unit pass · db pass · e2e pass |
| AC-10 | Head approval › only the assignee's head | `canApproveFor` (`organizations/contracts.ts`) · 404 for others (I4) | db `[AC-10]` | `@AC-10` | db pass · e2e pass |
| AC-11 | Head approval › direct head skips the step | APPROVE_TIME with `requesterIsHead` · `HEAD_SKIPPED` history | unit `[AC-11][AC-12]` · db `[AC-11]` | `@AC-11` | unit pass · db pass · e2e pass |
| AC-12 | Head approval › head further up does not skip | `headOf` from REQ-003 (direct head only) | unit `[AC-11][AC-12]` · db `[AC-12]` | `@AC-12` | unit pass · db pass · e2e pass |
| AC-13 | Head approval › first executive decides | compare-and-set update · `TICKET_STATE_CHANGED` · S2 (no self-approval) | unit `[AC-13]` · db `[AC-13]` (also at once) · db S2 | `@AC-13` | unit pass · db pass · e2e pass |
| AC-14 | Head approval › new head after a move | head read in the approving transaction | db `[AC-14]` | `@AC-14` | db pass · e2e pass |
| AC-15 | Rejection, send-back and resending › resend needs a new estimate | HEAD_DECLINE (optional reason, S5) · RESEND clears the estimate | unit `[AC-15][AC-16]` · db `[AC-15]` | `@AC-15` | unit pass · db pass · e2e pass |
| AC-16 | Rejection, send-back and resending › new assignee | REASSIGN · `FORMER_ASSIGNEE` participant | unit `[AC-15][AC-16]` · db `[AC-16]` | `@AC-16` | unit pass · db pass · e2e pass |
| AC-17 | Cancelling a Ticket › at any step | CANCEL · `task.ticket-cancelled.v1` (T3) | unit `[AC-17]` · db `[AC-17]` | `@AC-17` | unit pass · db pass · e2e pass |
| AC-18 | Task status › follows its Tickets | `taskStatus` | unit `[AC-18]` · db `[AC-18]` | `@AC-18` | unit pass · db pass · e2e pass |
| AC-19 | projects › Closing a project with open Tasks | `project.status-changed.v1` (`projects/projects.routes.ts`) · subscriber in `tasks/index.ts` · `PROJECT_CLOSED` guard (T2) · GET /tasks/open-count (I1) · close warning on `pages/project-detail.component.*` | db `[AC-19]` (before and after delivery) | `@AC-19` | db pass · e2e pass |
| AC-20 | Isolation of Tasks | RLS on Task, TaskRevision, Ticket, TaskParticipant, TaskHistory · `withOrg` | db `[AC-20]` (API, direct reads and a refused insert) | `@AC-20` (API) | db pass · e2e pass |
| AC-21 | Editing a Task and revisions › resend makes a new revision | `newRevision` (Task row lock) · `estimatedRevision` · GET /tasks/{id}/revisions/{n} | db `[AC-21]` · db concurrency (two resends at once) | `@AC-21` | db pass · e2e pass |
| AC-22 | Todo and Follow up › moves as it goes | `listFor` · GET /me/todo, /me/follow-up (I3) · `pages/task-list.component.*` | unit `[AC-22]` · db `[AC-22]` | `@AC-22` | unit pass · db pass · e2e pass |
| AC-23 | Todo and Follow up › rejected, sent back, Hold | `turnOf` | unit `[AC-23]` · db `[AC-23]` | `@AC-23` | unit pass · db pass · e2e pass |
| AC-24 | Who can open a Task › others refused; replaced assignee reads | `canRead` (participants, S6) · actions computed per caller | db `[AC-24]` | `@AC-24` | db pass · e2e pass |

Also checked:
- **Migration:** additive (new enums and tables only). CI applied all migrations to a fresh database.
- **Module boundaries:**
  - `tasks` reaches `organizations`, `projects` and `accounts` only through their `contracts.ts`
  - `projects` never imports `tasks`; it publishes an event instead
  - the architecture test passes
- **Regression:**
  - API unit tests: 78 pass
  - DB tests: 97 pass, 70 of them for REQ-001 to REQ-004
  - Landing page: Todo is now the landing page (T7), so earlier e2e tests expect `/todo` after choosing an organisation (I8). They were updated during delivery; four that still looked for the organisation name on the landing page were fixed and passed at the final verification on 2026-11-29.
- **Not covered yet:**
  - BR-20 (re-notify) and notifying the assignee of a cancellation → REQ-008. The event is emitted already.
  - The "done" step of the Task status → REQ-006.

## REQ-006 start work, submit, recheck, done, transfer, more Tickets and Mark as Done (with REQ-005 v5)

- **Requirements:** [REQ-006](../requirements/REQ-006-work-submit-transfer/requirement.md) v4 signed, and [REQ-005](../requirements/REQ-005-tasks-tickets/requirement.md) v5 re-signed, by the BA on 2026-11-24 (G1)
- **Change:** [`req-006-work-submit-transfer`](../openspec/changes/archive/2026-11-24-req-006-work-submit-transfer/proposal.md), approved by the SA and tech lead on 2026-11-24 (G2)
- **Built:** commit `0d4976b`, merged into `develop` as `a3e673b` without a pull request, at the user's request
  - CI on `develop` is green: run 45280674039, with `api` unit and DB tests on a fresh database, and `specs`
  - the web build is green locally; CI has no web job
- **Gate:** **G5 archived** on 2026-11-24; current behaviour is in `openspec/specs/tasks` and `openspec/specs/projects`. G4 was met under CLAUDE.md G4:
  - every AC has a tagged Playwright test and a plan entry in [`e2e/specs/req-006-work-submit-transfer.md`](../e2e/specs/req-006-work-submit-transfer.md)
  - the REQ-005 suite was updated for waiting to start
  - both suites (18 and 24 tests) passed at the final verification on 2026-11-29 (see the top of this file)

Code paths are relative to `api/src/modules/` and `web/src/app/`.
- **Tests:**
  - "unit" is `tasks/domain/tasks.test.ts`
  - "db" is `api/src/db-tests/req-006.db-test.ts`
  - "e2e" is `e2e/tests/req-006-work-submit-transfer.spec.ts`, with shared steps in `e2e/tests/helpers/tasks.ts`
- **Code:**
  - routes are in `tasks/tasks.routes.ts`
  - pages are `pages/task-detail.component.*` and `pages/task-list.component.*`

| AC | Spec (tasks › …) | Code | Unit / db test | E2E test | Result |
| --- | --- | --- | --- | --- | --- |
| AC-1 | Starting work › the assignee starts an approved Ticket | HEAD_APPROVE → WAITING_START · POST /tickets/{id}/start · `startedAt` | unit `[AC-1][AC-2]` · db `[AC-1]` | `@AC-1` | unit pass · db pass · e2e pass |
| AC-2 | Head approval (modified) › direct head → waiting to start | APPROVE_TIME with `requesterIsHead` | unit `[AC-1][AC-2]` · db `[AC-2]` | `@AC-2` | unit pass · db pass · e2e pass |
| AC-3 | Submitting work › solution 1–500 | `checkText` · POST …/submit · Submit dialog | unit `[AC-3]` · db `[AC-3]` | `@AC-3` | unit pass · db pass · e2e pass |
| AC-4 | Reviewing work › accept → done with times | POST …/accept · `doneAt` · elapsed on the card | unit `[AC-4][AC-5][AC-6]` · db `[AC-4]` | `@AC-4` | unit pass · db pass · e2e pass |
| AC-5 | Reviewing work › return needs a note | POST …/return · `note` | unit `[AC-4][AC-5][AC-6]` · db `[AC-5]` | `@AC-5` | unit pass · db pass · e2e pass |
| AC-6 | Recheck › restart, more than once | POST …/restart · new `startedAt` | unit `[AC-4][AC-5][AC-6]` · db `[AC-6]` | `@AC-6` | unit pass · db pass · e2e pass |
| AC-7 | Done is final › new Ticket for the same person | no action from DONE · index without DONE (T2) · POST /tasks/{id}/tickets | unit `[AC-7]` · db `[AC-7]` | `@AC-7` | unit pass · db pass · e2e pass |
| AC-8 | Transferring a Ticket › accepted | REQUEST_TRANSFER, ACCEPT_TRANSFER · `afterTransfer` · `TRANSFER_TARGET`, `FORMER_ASSIGNEE` (I2) | unit `[AC-8][AC-9][AC-10]` · db `[AC-8]` | `@AC-8` | unit pass · db pass · e2e pass |
| AC-9 | Transferring a Ticket › waiting for estimate and Recheck keep their step | `afterTransfer` | unit `[AC-8][AC-9][AC-10]` · db `[AC-9]` | `@AC-9` | unit pass · db pass · e2e pass |
| AC-10 | Transferring a Ticket › declined or cancelled | DECLINE_TRANSFER, CANCEL_TRANSFER → `transferFromStatus` | unit `[AC-8][AC-9][AC-10]` · db `[AC-10]` | `@AC-10` | unit pass · db pass · e2e pass |
| AC-11 | Transferring a Ticket › same team only | `sameTeam` (`organizations/contracts.ts`) · teammates from GET /org-chart (I3) | db `[AC-11]` | `@AC-11` | db pass · e2e pass |
| AC-12 | Transferring a Ticket › only some steps | `TRANSFERABLE` | unit `[AC-12]` · db `[AC-12]` | `@AC-12` | unit pass · db pass · e2e pass |
| AC-13 | Adding Tickets to a Task | POST /tasks/{id}/tickets · `canAddTickets` · Task row lock (I6) | unit `[AC-13]` · db `[AC-13]` · db concurrency (with Mark as Done) | `@AC-13` | unit pass · db pass · e2e pass |
| AC-14 | Mark as Done; Task status (modified) | `taskStatus` with `markedDone` · POST /tasks/{id}/mark-done | unit `[AC-14]` · db `[AC-14]` | `@AC-14` | unit pass · db pass · e2e pass |
| AC-15 | Cancelling a Ticket (modified) › new steps | CANCEL from every live step | unit `[AC-15]` · db `[AC-15]` | `@AC-15` | unit pass · db pass · e2e pass |
| AC-16 | Todo and Follow up (modified) | `turnOf`, `listFor` · Mark as Done row (T4, I7) | unit `[AC-16]` · db `[AC-16]` | `@AC-16` | unit pass · db pass · e2e pass |
| AC-17 | Task history (modified) › work steps | history actions · `task.ticket-changed.v1` (T3, I4) | db `[AC-17]` | `@AC-17` | db pass · e2e pass |
| AC-18 | projects › Closing a project (modified) › done Tickets stay done | subscriber in `tasks/index.ts` with live Tickets only · open count | db `[AC-18]` | `@AC-18` | db pass · e2e pass |

### REQ-005 v5 rows (changed rules)
| REQ-005 AC | Change | Test | Result |
| --- | --- | --- | --- |
| AC-10, AC-11, AC-13, AC-14 | approval → waiting to start (BR-16) | db `req-005.db-test.ts` (updated) · e2e `req-005-tasks-tickets.spec.ts` (updated) | db pass · e2e pass |
| AC-18 | waiting to start counts as in progress (BR-22) | unit `[REQ-005][AC-18]` · db | unit pass · db pass |
| AC-21 | Kob presses Start before the check | db and e2e updated | db pass · e2e pass |
| AC-19 | open Task = not marked done (BR-27) | db REQ-006 `[AC-18]` | db pass |

Also checked:
- **Migration:** two parts (I1). Part 1 adds enum values and nullable columns. Part 2 replaces the live-Ticket index (T2, approved exception to rule 8) and backfills `startedAt`. CI applied all migrations to a fresh database.
- **Module boundaries:** `tasks` reaches `organizations` and `projects` only through `contracts.ts`; the architecture test passes.
- **Regression:**
  - API unit tests: 88 pass
  - DB tests: 117 pass, 97 of them for REQ-001 to REQ-005
- **Not covered yet:**
  - notifications for submit and transfer requests → REQ-008 (the event is emitted)
  - overload warnings when adding Tickets or transferring → REQ-007

## REQ-007 workload, overload warnings, dashboards and the member page

- **Requirement:** [REQ-007](../requirements/REQ-007-overload-dashboard/requirement.md) v4, signed by the BA on 2026-11-24 (G1)
- **Change:** [`req-007-overload-dashboard`](../openspec/changes/archive/2026-11-24-req-007-overload-dashboard/proposal.md), approved by the SA and tech lead on 2026-11-24 (G2)
- **Built:** commit `c5b944c`, merged into `develop` as `eee637e` without a pull request, at the user's request
  - CI on `develop` is green: run 45365877459, with `api` unit and DB tests on a fresh database, and `specs`
  - the web build is green locally; CI has no web job
  - the UI was checked by hand in the browser pane with sample data: dashboard, member page, project workload, and the warning in New task
- **Gate:** **G5 archived** on 2026-11-24; current behaviour is in `openspec/specs/workload`. G4 was met under CLAUDE.md G4:
  - every AC has a tagged Playwright test and a plan entry in [`e2e/specs/req-007-overload-dashboard.md`](../e2e/specs/req-007-overload-dashboard.md)
  - the REQ-002 and REQ-003 suites were updated for the member page
  - the suite of 13 tests passed at the final verification on 2026-11-29 (see the top of this file)
  - AC-12 and AC-13 each wait about 70 seconds

Code paths are relative to `api/src/modules/` and `web/src/app/`.
- **Tests:**
  - "unit" is `tasks/domain/workload.test.ts`, plus `organizations/domain/org-chart.test.ts` for the team subtree
  - "db" is `api/src/db-tests/req-007.db-test.ts`
  - "e2e" is `e2e/tests/req-007-overload-dashboard.spec.ts`
- **Code:**
  - routes are in `tasks/workload.routes.ts`
  - pages are `pages/dashboard.component.*`, `pages/member-detail.component.*`, `pages/project-detail.component.*` and `pages/overload-warning.component.ts`

| AC | Spec (workload › …) | Code | Unit / db test | E2E test | Result |
| --- | --- | --- | --- | --- | --- |
| AC-1 | Workload of a person › waiting to start does not count | `COUNTED`, `workloadOf` · GET /workload/team | unit `[AC-1]` · db `[AC-1]` | `@AC-1` | unit pass · db pass · e2e pass |
| AC-2 | Workload of a person › submitted counts, done does not | `workloadOf` (one decimal) | unit `[AC-2]` · db `[AC-2]` | `@AC-2` | unit pass · db pass · e2e pass |
| AC-3 | Team dashboard › head sees team and teams under it | `visibleMembers`, `teamSubtree` (`organizations`) | unit `[AC-3]` (subtree) · db `[AC-3]` | `@AC-3` | unit pass · db pass · e2e pass |
| AC-4 | Team dashboard › executives and admins see everyone; an employee sees themself | `visibleMembers` | db `[AC-4]` | `@AC-4` | db pass · e2e pass |
| AC-5 | Team dashboard › inactive members not shown | `workloadPeople` (active only) | db `[AC-5]` | `@AC-5` | db pass · e2e pass |
| AC-6 | Member page › an admin edits there | `pages/member-detail.component.*` (I2, I4) · PUT /members/{id}/hours | db `[AC-6]` | `@AC-6` | db pass · e2e pass |
| AC-7 | Isolation of workload | RLS on every table read · `withOrg` | db `[AC-7]` | `@AC-7` | db pass · e2e pass |
| AC-8 | Overload levels | `workloadOf` (S3: strictly more) | unit `[AC-8]` · db `[AC-8]` | `@AC-8` | unit pass · db pass · e2e pass |
| AC-9 | Warning when choosing people | GET /workload/people (I1) · `app-overload-warning` in four dialogs (T4) | db `[AC-9]` | `@AC-9` (New task) | db pass · e2e pass · checked by hand |
| AC-10 | Member page › an employee sees without editing | GET /workload/members/{id} · titles only for readable Tasks (S1) | db `[AC-10]` | `@AC-10` | db pass · e2e pass |
| AC-11 | Project dashboard | GET /workload/projects/{id} (I5) · project page section | db `[AC-11]` | `@AC-11` | db pass · e2e pass · checked by hand |
| AC-12 | Ticket over its estimate | `overEstimate` · flag on GET /tasks/{id} · tag on the Ticket card | unit `[AC-12]` · db `[AC-12]` | `@AC-12` | unit pass · db pass · e2e pass |
| AC-13 | Member page › done Tickets show estimate against actual | `actualMinutes`, `overEstimate` | unit `[AC-13]` · db `[AC-13]` | `@AC-13` | unit pass · db pass · e2e pass |

Also checked:
- **Migration:** none; every figure is worked out from existing tables (T2).
- **Module boundaries:** `tasks` reaches `organizations`, `projects` and `accounts` only through `contracts.ts`. The architecture test caught a unit test that imported `organizations` directly, and that test was moved (I6).
- **Regression:**
  - API unit tests: 94 pass
  - DB tests: 131 pass, 117 of them for REQ-001 to REQ-006
  - The members dialogs are gone (T3). The REQ-002 and REQ-003 e2e tests now open the member page and come back with `backToMembers`. The member page shows the same `members-notice` text as the dialog did.
- **Not covered yet:** telling people that work has reached their step → REQ-008.

## REQ-008 web notifications

- **Requirement:** [REQ-008](../requirements/REQ-008-notifications/requirement.md) v3, signed by the BA on 2026-11-24 (G1)
- **Change:** [`req-008-notifications`](../openspec/changes/archive/2026-11-24-req-008-notifications/proposal.md), approved by the SA and tech lead on 2026-11-24 (G2)
- **Built:** commit `4e19fe7`, merged into `develop` as `a6fd2b9` without a pull request, at the user's request
  - CI on `develop` is green: run 45390883009, with `api` unit and DB tests on a fresh database, and `specs`
  - the web build is green locally; CI has no web job
  - the UI has not been checked by hand yet
- **Gate:** **G5 archived** on 2026-11-24; current behaviour is in `openspec/specs/notifications` and the "Reminding" requirement of `openspec/specs/tasks`. G4 was met under CLAUDE.md G4:
  - every AC has a tagged Playwright test and a plan entry in [`e2e/specs/req-008-notifications.md`](../e2e/specs/req-008-notifications.md)
  - the suite of 14 tests (AC-8 and AC-13 share one) passed at the final verification on 2026-11-29 (see the top of this file)
  - AC-14 waits up to 2 minutes for the real due-date job
- **Live updates (client question R29-Q5):** Server-Sent Events (design T4). The web reads `GET /notifications/stream` with fetch, so the token goes in a header. It reconnects by itself and reloads the list after a drop.

Code paths are relative to `api/src/modules/` and `web/src/app/`.
- **Tests:**
  - "unit" is `notifications/domain/recipients.test.ts` and `tasks/domain/reminders.test.ts`
  - "db" is `api/src/db-tests/req-008.db-test.ts`
  - "e2e" is `e2e/tests/req-008-notifications.spec.ts`
- **Code:**
  - the module is `notifications/`: `handlers.ts` (subscribers), `notifications.routes.ts` (list, read, read all, delete, stream), `live.ts`, `store.ts`, `index.ts` (30-day clean-up)
  - reminders are `POST /tickets/{id}/remind` in `tasks/tasks.routes.ts`; the due-date job is `tasks/due-reminders.ts`
  - the web parts are `core/notifications.service.ts`, `pages/notification-bell.component.*` and the Remind row in `pages/task-detail.component.*`

| AC | Spec (notifications › … / tasks › …) | Code | Unit / db test | E2E test | Result |
| --- | --- | --- | --- | --- | --- |
| AC-1 | Bell › new notification opens the Task | `createdEvents` (tasks) · `stepTarget` · bell `link()` | unit `[AC-1]` · db `[AC-1]` | `@AC-1` | unit pass · db pass · e2e pass |
| AC-2 | Ticket steps › estimate and time approval | `stepTarget` with `turnOf` (T2) · `headIds` | unit `[AC-2]` · db `[AC-2]` | `@AC-2` | unit pass · db pass · e2e pass |
| AC-3 | Ticket steps › submit and Recheck | `stepTarget` | unit `[AC-3]` · db `[AC-3]` | `@AC-3` | unit pass · db pass · e2e pass |
| AC-4 | Ticket steps › transfer request | `transferToUserId` on `task.ticket-changed.v1` | unit `[AC-4]` · db `[AC-4]` | `@AC-4` | unit pass · db pass · e2e pass |
| AC-5 | Cancelled Tickets | `task.ticket-cancelled.v1` subscriber, one per Ticket (S2) | unit `[AC-5]` · db `[AC-5]` | `@AC-5` | unit pass · db pass · e2e pass |
| AC-6 | The actor is not told | `stepTarget`, `headRecipients` skip the actor | unit `[AC-6]` · db `[AC-6]` | `@AC-6` | unit pass · db pass · e2e pass |
| AC-7 | Bell › read all | POST /notifications/read-all, /{id}/read | db `[AC-7]` | `@AC-7` | db pass · e2e pass |
| AC-8 | Organisations › only the chosen one | RLS `notification_owner` · stream filter by organisation | db `[AC-8]` | `@AC-8` | db pass · e2e pass |
| AC-9 | Reminding › assignee, once a day | `remindTarget`, `nextRemindAt` · compare-and-set on `lastRemindedAt` | unit `[AC-9]` · db `[AC-9]` | `@AC-9` | unit pass · db pass · e2e pass |
| AC-10 | Reminding › the head | `task.reminded.v1` with target HEAD · `headIds` | unit `[AC-10]` · db `[AC-10]` | `@AC-10` | unit pass · db pass · e2e pass |
| AC-11 | Live › without reloading | `live.ts`, GET /notifications/stream (T4) · `NotificationsService.connect` | db `[AC-11]` (real stream) | `@AC-11` | db pass · e2e pass |
| AC-12 | Roles and positions | `organization.member-roles-changed.v1`, `project.positions-changed.v1` | db `[AC-12]` | `@AC-12` | db pass · e2e pass |
| AC-13 | Organisations › invitations in every organisation | `organization.invitation-created.v1` · null organisation, `app.notify_account` (T3) | db `[AC-13]` | `@AC-13` | db pass · e2e pass |
| AC-14 | Due dates | `dueKinds`, `dueWindow` · `runDueReminders` · `TaskDueReminder` key (T5) | unit `[AC-14]` · db `[AC-14]` | `@AC-14` (30 minutes before) | unit pass · db pass · e2e pass |
| AC-15 | Keeping › 30 days and delete | `keepSince` · `cleanupNotifications` · DELETE /notifications/{id} | unit `[AC-15]` · db `[AC-15]` | `@AC-15` (delete) | unit pass · db pass · e2e pass |

Also checked:
- **Migrations:**
  - `20261125200000_req008_notifications` is additive: two enums, two tables and `Ticket.lastRemindedAt`, with RLS
  - `20261125200100_req008_cleanup_read` was added during G3. The DB test found that the clean-up deleted nothing, because PostgreSQL also applies SELECT policies to the rows a DELETE with a WHERE reads
- **Events:** the new fields on the task events are additive. A `task.ticket-changed.v1` written before REQ-008 is skipped, because it lacks the Requester.
- **Redelivery:** a redelivered event adds no second notification (db test); `onceFor` with `notifications.*` consumers.
- **Module boundaries:** `notifications` reads only its own table and reaches `tasks`, `organizations`, `projects` and `accounts` through `contracts.ts`; the architecture test passes.
- **Regression:**
  - API unit tests: 108 pass
  - DB tests: 147 pass, 131 of them for REQ-001 to REQ-007
  - web unit tests: 5 pass
- **Known limit:** an open stream is not closed when its token expires. The next reconnect after expiry gets 401 and logs out.

## REQ-014 loading states (skeleton, failure and Try again)

- **Requirement:** [REQ-014](../requirements/REQ-014-loading-states/requirement.md) v3, signed by the BA on 2026-11-29 (G1)
- **Change:** [`req-014-loading-states`](../openspec/changes/archive/2026-12-02-req-014-loading-states/proposal.md), approved by the SA and tech lead on 2026-12-01 (G2). S1–S4 and T1–T6 were accepted as proposed.
- **Built:** on branch `feature/req-014-loading-states`, web only, with no API, data or event change
  - web build is green locally
  - web unit tests: 14 pass, 9 of them new for REQ-014
  - CI green on `develop` after the merge (e822880): specs and api jobs, [run 46713734372](https://github.com/tsiriuthen/ticket-workload/actions/runs/46713734372)
  - the UI has not been checked by hand yet
- **Gate:**
  - G3 met on 2026-12-02: every task ticked, CI green on `develop`
  - G4: every AC has a tagged Playwright test and a plan entry in [`e2e/specs/req-014-loading-states.md`](../e2e/specs/req-014-loading-states.md)
  - G5 met on 2026-12-02: archived as `2026-12-02-req-014-loading-states`; [`openspec/specs/loading-states`](../openspec/specs/loading-states/spec.md) created with its Purpose (9 requirements, 12 scenarios)
- **E2E run, 2026-12-02 (local, on request, ahead of the final verification):** `npx playwright test tests/req-014-loading-states.spec.ts`, **11 of 11 pass** on the fourth run. The earlier runs found:
  - two app defects, fixed:
    - the first skeleton row of every table was not drawn. `p-table` skips a row whose data is falsy, and the first row's item was `0`. That row carries the screen-reader label (BR-7), so tables were not announced. The fill rows now count from 1.
    - page skeletons stopped about halfway down the view (BR-4). `p-skeleton` sets its own inline height, which overrode the 48 px line height. Each line is now wrapped in `.skeleton__line`.
  - two locator fixes, with the assertions unchanged:
    - `statusOf()` finds `role="status"` both on a part skeleton itself and inside a table's first row
    - AC-5 checks the project list on screen after loading. The Archive tab shares the `projects-empty` test id and rightly shows that it is empty.
  - failures from a slow database at start-up: transactions over Prisma's 5 s limit during test setup. They were not repeated in later runs.
- **Not run:** the rest of the e2e suite (REQ-001 to REQ-013). It still runs in full at the final verification before release.

Code paths are relative to `web/src/app/`.
- **Tests:**
  - "unit" is `core/loadable.test.ts` and `core/notifications-merge.test.ts`
  - "e2e" is `e2e/tests/req-014-loading-states.spec.ts`
- **Code:**
  - the state of a load is `core/load-runner.ts` and `core/loadable.ts` (T1)
  - the skeleton is `pages/skeleton.component.ts`, with `pages/table-skeleton.ts` for table rows that fill the view (T2, T3)
  - the failure block is `pages/load-failed.component.ts` (T4)
  - the bell's first load and the live merge are `core/notifications.service.ts` and `core/notifications-merge.ts` (T5)
  - styles are `styles/loading.css` plus `--skeleton-row-height` in `styles/tokens.css`; texts are `loading.*` in `core/messages.ts` (T6)

| AC | Spec (loading-states › …) | Code | Unit test | E2E test | Result |
| --- | --- | --- | --- | --- | --- |
| AC-1 | Skeleton while loading › frame and skeleton at once | `FillRowsDirective`, `SkeletonRowComponent` · `task-list` | – | `@AC-1` | e2e pass |
| AC-2 | Result after loading › data replaces the skeleton | `LoadRunner.load` (ready) | unit `[AC-2]` | `@AC-2` | unit pass · e2e pass |
| AC-3 | Result after loading › empty message | `view.ready()` before the empty message in each part | – | `@AC-3` | e2e pass |
| AC-4 | Parts › each table | `task-list`, `dashboard`, `members`, `projects`, `project-detail` (Task table) | – | `@AC-4` | e2e pass |
| AC-5 | Skeleton while loading › Projects never flash empty | `projects` empty only when `view.ready()` | – | `@AC-5` | e2e pass |
| AC-6 | Loading is announced | `role="status"` with `loading.label` | – | `@AC-6` | e2e pass |
| AC-7 | Load failure and retry | `LoadRunner` failed and `retry()` · `LoadFailedComponent` | unit `[AC-7]` | `@AC-7` | unit pass · e2e pass |
| AC-8 | Reload after an action | `members`, `member-detail` reload through `view.load` | unit `[AC-8]` | `@AC-8` | unit pass · e2e pass |
| AC-9 | Small screens | same components; `loading.css` small-screen rule | – | `@AC-9` | e2e pass |
| AC-10 | Parts › every other part | `SkeletonComponent` in every part of BR-2 and S3 | – | `@AC-10` | e2e pass |
| AC-11 | Live updates | `NotificationsService.load` merges with `mergeNewest`; only `firstLoad` uses `view` | unit `[AC-11]` | `@AC-11` | unit pass · e2e pass |

Also checked:
- **Parts in S3:**
  - the no-organisation page
  - the transfer, reassign and add-helper lists and an old revision on Task detail
  - the positions list on project detail
  - also the owner list in the new-project dialog, which is a load the BR-2 list does not name, so it follows S3 "all of them"
- **Expired session:** a 401 during a load is left to the auth interceptor, which logs out; it never shows the failure block (unit test).
- **Existing e2e tests:** none changed. Their locators wait for rows that now appear after a skeleton, and their test ids are kept. This is confirmed only when the suite runs.
