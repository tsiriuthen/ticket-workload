# Tasks: req-001-account-org-signup

Do not start before `proposal.md` has `Approved-by:` filled in (G2).

Layout changed after G2: everything is in this repository, the API in `api/` and the web app in `web/` (design.md, I1).

## 1. api/
- [x] 1.1 Create `api/` from the gighub-api skeleton (Hapi, Prisma, node:test, architecture test, outbox) and an `.env.example`
- [x] 1.2 `db/init.sql`: application role without BYPASSRLS, database owned by it — _role tw_app: not superuser, no BYPASSRLS (checked in pg_roles)_
- [x] 1.3 Migration (REQ-001): `users`, `organizations`, `memberships`, `subscriptions`, row-level security policies, unique indexes on `users.email` and `organizations.name` — _applied; `prisma migrate diff` finds no drift; FORCE RLS on all three tables_
- [x] 1.4 `accounts` domain: `passwordChecks`, `isValidPhone`, lockout rules
- [x] 1.5 [REQ-001][AC-2] password checklist rules · [REQ-001][AC-3] non-English letter and space rejected
- [x] 1.6 [REQ-001][AC-4] phone validation per country code
- [x] 1.7 [REQ-001][AC-8] lockout after 5 in a row · [REQ-001][AC-9] reset on success
- [x] 1.8 `accounts` routes: `POST /accounts` (sign-up), `POST /session` (login), `POST /session/organization` (choose or switch) — _covered by src/db-tests, 13/13 pass_
- [x] 1.9 `subscriptions` domain: `timingFor`, `isInTrial` (`trialDaysLeft` moved to web/, S1) · [REQ-001][AC-12] first organisation gets 90 days and the package from day 91 · [REQ-001][AC-13] second organisation has no trial · [REQ-001][AC-16] 10 days in → 80 left
- [x] 1.10 `subscriptions` contract `startSubscription`, `PUT /subscription/package` (change during trial, AC-17), sample package seed — _covered by src/db-tests, 13/13 pass_
- [x] 1.11 `organizations` routes: `GET /me/organizations`, `POST /organizations` with the trial claim in one transaction, `organization.created.v1` outbox event — _covered by src/db-tests, 13/13 pass_
- [x] 1.12 [REQ-001][AC-14] exact-match name uniqueness after trimming the ends (S2) · [REQ-001][AC-15] isolation test: organisation A's rows invisible under B — _DB tests pass_
- [x] 1.12a All timestamps stored as `timestamptz` in UTC and returned as ISO 8601 with `Z` (S1) — _every column is timestamptz_
- [x] 1.13 Concurrency tests: two creations by one account give one trial; parallel wrong passwords still lock — _all three race tests pass_
- [x] 1.14 `npm test` and `npm run typecheck` green

## 2. web/
- [x] 2.1 Create `web/` from the gighub-web skeleton, with Thai and English translation files and a language switch
- [x] 2.2 Sign-up page with the live password checklist, country-code phone input and consent checkbox (AC-1 to AC-6)
- [x] 2.3 Login page with the single failure message and the locked state (AC-7 to AC-9) — _checked by hand against the running API_
- [x] 2.4 Choose-organisation page and organisation switcher; guard that sends users without a chosen organisation there (AC-10) — _checked by hand: blocked before choosing, switch works_
- [x] 2.5 No-organisation page with "create organisation" and the wait-for-invite note (AC-11) — _checked by hand_
- [x] 2.6 Create-organisation page with package selection and no payment fields (AC-12, AC-13, AC-14) — _checked by hand: duplicate with spaces refused, second organisation has no trial_
- [x] 2.7 Trial status page with days left and the day-91 package, and a change-package action (AC-16, AC-17); `trialDaysLeft` counts days in the display time zone, the browser's in this change (S1) · [REQ-001][AC-16] unit test including a creation time just before midnight — _checked by hand: 90 days, package change keeps the end date_
- [x] 2.8 English text for every screen in this change (AC-18) and `npm run build` green

## 3. e2e
- [x] 3.1 Set up `e2e/` (Playwright, config that starts the API and web app) — _e2e/ with Playwright 1.65; config starts or reuses api and web; browser time zone Asia/Bangkok_
- [x] 3.2 Test plan `e2e/specs/req-001-account-org-signup.md` from the scenarios — _e2e/specs/req-001-account-org-signup.md_
- [x] 3.3 `e2e/tests/req-001-account-org-signup.spec.ts`, one test per AC tagged `@REQ-001 @AC-n` — _18 tests, one per AC_
- [x] 3.4 Run `npx playwright test --grep @REQ-001`, all green (G4) — _18/18 passed; --repeat-each=2: 36/36, none flaky_
- [x] 3.5 Create `docs/traceability.md` with the REQ-001 row: AC → scenario → code → unit test → e2e test → result — _docs/traceability.md_
