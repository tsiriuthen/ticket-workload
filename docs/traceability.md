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
