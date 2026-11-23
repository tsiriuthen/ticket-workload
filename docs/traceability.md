# Traceability

One section per requirement. "Result" records what was actually run; "not run" is never read as a pass.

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
