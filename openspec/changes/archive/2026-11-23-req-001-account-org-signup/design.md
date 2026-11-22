# Design: REQ-001 account sign-up, login and organisation creation

Choices marked **(proposal)** are not dictated by the requirement. The tech lead accepts or changes them at G2.

**G2 review, 2026-11-23:** the tech lead accepted every proposal (T1–T7), and the SA answered both open questions (see the end of this file).

## Repositories
> **Changed after G2 (2026-11-23, tech lead):** everything lives in one repository so a single clone is enough. The API is in `api/` and the web app in `web/`. Wherever this file, the proposal or the tasks say "ticket-workload-api" or "ticket-workload-web", read `api/` or `web/`. This does not change any behaviour in the specs.

This is the first change, so both code folders start here.

**api/** (was ticket-workload-api)
- Skeleton follows `gighub-api`: Hapi 21, Prisma 6, node:test, the architecture test and outbox events.
- **(proposal)** Copy that skeleton rather than start empty.

**web/** (was ticket-workload-web)
- Skeleton follows `gighub-web`: Angular 20, standalone components and signals.
- **(proposal)** Use `@angular/localize` or a JSON translation file for Thai and English. Either way, no hard-coded strings.

## Modules and ownership

| Module | Owns | Rules |
| --- | --- | --- |
| `accounts` | `users`, login sessions, lockout | BR-1 to BR-8 |
| `organizations` | `organizations`, `memberships`, the chosen organisation in a session | BR-10 to BR-15 |
| `subscriptions` | `subscriptions`, the sample package list | BR-16 to BR-19 |

### How the modules talk
- **Creating an organisation:** `organizations` calls `subscriptions.contracts.startSubscription({ organizationId, userId, packageCode })` inside the same database transaction. This is a synchronous contract call, not an event, because the organisation must not exist without a subscription.
- **Trial lock:** `subscriptions` decides whether a trial is granted and claims the account's trial in that same transaction (see Concurrency).
- **Event:** `organization.created.v1 { organizationId, createdBy, createdAt }` is published through the outbox, for later REQs such as notifications. Nothing consumes it in this change.

## Data

| Table | Holds organisation data? | Row-level security |
| --- | --- | --- |
| `users` | No: one row per account across organisations | None. Reached only through `accounts`. Never returned to another user except name and email via memberships in later REQs |
| `organizations` | Yes | Policy: `id` is in the user's memberships, and equals the chosen organisation for reads of organisation data |
| `memberships` (`user_id`, `organization_id`, `role`) | Yes | Policy: `organization_id = current_setting('app.org_id')`. A separate narrow function lists the current user's own memberships for the choose screen |
| `subscriptions` (`organization_id`, `package_code`, `trial_ends_at` nullable, `package_effective_at`) | Yes | Policy on `organization_id` |

- The API connects as a role without BYPASSRLS. Each request sets `app.user_id` and `app.org_id` inside its transaction.
- An isolation test proves that organisation A's rows are invisible when `app.org_id` is B (AC-15).
- `users.trial_used_at` (nullable) records that the account's trial is used (BR-16).
- **Organisation name:** leading and trailing whitespace is trimmed before it is saved or compared (SA decision S2). A unique index sits on the stored, trimmed value. There is no lower-casing and no folding of spaces inside the name, so "ABC Co" and "abc co" both fit, while " ABC Co " is the same name as "ABC Co" (BR-14).
- **Time (SA decision S1):** every timestamp is a `timestamptz` stored in UTC (+00:00). The API sends ISO 8601 with `Z`. The web app converts every time it shows into the time zone the front end uses for display.
- All migrations are new tables, so they are additive.

## Rules in code (pure functions in `domain/`)
- **`passwordChecks(pw)`:** returns each rule's pass or fail. The web checklist and the API both use the same rules (BR-4, BR-5). Allowed characters are printable ASCII except space, U+0021 to U+007E. **(proposal)** This is how "every symbol on an English keyboard" (R7-Q8) becomes code.
- **`isValidPhone(countryCode, number)`:** **(proposal)** uses `libphonenumber-js`, the standard for per-country validation (BR-3).
- **`trialFor(user, now)`:** if `trial_used_at` is null, returns `trial_ends_at = now + 90 days` and `package_effective_at = trial_ends_at`. Otherwise returns `trial_ends_at = null` and `package_effective_at = now` (BR-16, BR-18).
- **`trialDaysLeft(trialEndsAt, now, timeZone)`:** whole days left, with days counted in the display time zone (BR-16, AC-16, S1). The function lives in the web app, because the display time zone is a front-end choice. The API returns only `trialEndsAt`.
- **Lockout:** `failed_login_count` and `locked_until` on `users`. Five failures in a row set `locked_until = now + 5 min`, and a successful login resets the count (BR-8).
- **Passwords:** **(proposal)** stored as argon2id hashes (requirement section 6).

## Sessions and choosing an organisation
- **(proposal)** Login returns a JWT with the user id and no organisation.
- **Choosing an organisation:** `POST /session/organization` checks the membership and returns a new token carrying `org_id`. Switching repeats this call without asking for the password again (BR-10).
- Work routes need a token that carries `org_id`. Without it they respond 403, and the web app routes the user to the choose screen (AC-10, AC-11).

## Concurrency and duplicate requests
- **Two organisations created at the same time by one account:** the trial is claimed with `UPDATE users SET trial_used_at = now() WHERE id = $1 AND trial_used_at IS NULL` inside the creation transaction. Exactly one request wins the trial, and the other creates its organisation with no trial (BR-16, BR-18).
- **Same name created twice at the same time:** the unique index rejects the second request, and the API returns the "name already taken" response (AC-14).
- **Parallel wrong passwords:** the failure counter is incremented with a single `UPDATE ... SET failed_login_count = failed_login_count + 1 ... RETURNING`, so parallel attempts cannot skip the lock (BR-8).
- **Double-clicked sign-up:** the unique index on `users.email` turns the second click into "log in instead" (AC-6).

## Sample packages until REQ-011
- **(proposal)** Seed three sample packages (`sample-small`, `sample-medium`, `sample-large`) with no limits enforced. Mark them as sample data in the seed and on screen in non-production environments.
- REQ-011 will replace them with the real list. This is the team inference that the BA accepted at sign-off (requirement section 6).

## Implementation notes (after G2, for the tech lead)
| # | What changed from this design | Why | Effect on behaviour |
| --- | --- | --- | --- |
| I1 | One repository with `api/` and `web/` instead of three repositories | Tech lead request: one clone | None |
| I2 | The "trial used" flag is a `TrialClaim` table owned by `subscriptions` (primary key `userId`), not `users.trial_used_at` | A module must not write another module's table (CLAUDE.md rule 7). The primary key settles the race just as the conditional update would | None: one trial per account, race-safe |
| I3 | Argon2id comes from `@node-rs/argon2` | It ships prebuilt binaries, so it needs no install script. npm on this machine blocks install scripts | None |
| I4 | While an account is locked, login answers with the same `LOGIN_FAILED` as a wrong password | REQ-001 gives no wording for the locked state. This reuses the only message the client gave | Open question for the BA: should a locked account have its own message? |
| I5 | When the lock is set, the failure count starts again from 0 | Reading of "5 in a row" in BR-8 | After the 5 minutes, another 5 wrong passwords lock it again |
| I6 | Emails are compared lower-case and trimmed | So the same mailbox cannot have two accounts (BR-1) | "A@x.co" and "a@x.co" are one account |

## Decisions at G2 review (2026-11-23)
| # | Question | Decision |
| --- | --- | --- |
| T1–T7 | Technical proposals in this file | All accepted by the tech lead |
| S1 | In which time zone a trial day ends | Store every time in UTC (+00:00). What a time shows depends on the display time zone chosen on the front end |
| S2 | Spaces at the start and end of an organisation name | Trim them before saving and comparing |

### Team inference to confirm (does not block G2)
- **Display time zone in this change:** REQ-001 has no screen for choosing a time zone, so the web app uses the browser's time zone *(สรุปของทีม)*. A setting that lets users pick their own time zone would be a new requirement.
