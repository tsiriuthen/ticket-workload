# Design: REQ-002 invite members, roles and inactive members

Choices marked **(proposal)** are not dictated by the requirement. The tech lead accepts or changes them at G2.

**G2 review, 2026-11-23:** approved as proposed. The tech lead accepted every proposal (T1–T5 in summary.th.md), and the SA accepted both open questions as proposed (S1, S2; see the end of this file).

## Modules and ownership

| Module | Owns | Rules |
| --- | --- | --- |
| `organizations` | `Membership` (extended), `Invitation` (new) | BR-1 to BR-19, BR-21 |
| `accounts` | `User` (unchanged) | new contract only |

**How the modules talk.** `organizations` needs three things from `accounts`: whether an email has an account, and the names and phones for the member list. **(proposal)** It gets them through two read-only functions in `accounts/contracts.ts`: `userIdByEmail(email)` and `profilesOf(userIds)`. This follows the pattern REQ-001 used for `subscriptions.startSubscription`, and `organizations` never reads the `User` table itself. No events are added: nothing outside `organizations` reacts to invitations yet.

## Data

### Membership (extended, additive)
| Column | Type | Note |
| --- | --- | --- |
| `isAdmin` | boolean, default false | BR-1, BR-4 |
| `isExecutive` | boolean, default false | BR-1, BR-4 |
| `status` | enum `MemberStatus` (`ACTIVE`, `INACTIVE`), default `ACTIVE` | BR-16 |
| `statusChangedAt` | timestamptz, null | BR-16, BR-18 |

Notes:
- **Employee role:** there is no column for it, because every member is an employee (BR-1), so it cannot be removed (AC-15).
- **Expand step (CLAUDE.md rule 8):** the existing `role` column stays. Enum value `MEMBER` is added to `OrgRole`, and the new code keeps `role = ORG_ADMIN` when `isAdmin` and `MEMBER` otherwise. A release still on the old code then keeps working during a slot swap.
- **Backfill:** the migration sets `isAdmin = true` where `role = 'ORG_ADMIN'`. A later change drops `role` (contract step).

### Invitation (new)
| Column | Type | Note |
| --- | --- | --- |
| `id` | text (uuid) | |
| `organizationId` | text | RLS key |
| `email` | text | lower-case and trimmed, like accounts (REQ-001 I6) |
| `withAdmin`, `withExecutive` | boolean | roles beyond employee (BR-8) |
| `invitedBy` | text | user id |
| `createdAt`, `expiresAt` | timestamptz | `expiresAt = createdAt + 72 h` (BR-10) |
| `status` | enum `InvitationStatus` (`PENDING`, `ACCEPTED`, `DECLINED`, `CANCELLED`, `REPLACED`) | keeps history |
| `answeredAt` | timestamptz, null | |

A partial unique index on `(organizationId, email) WHERE status = 'PENDING'` keeps at most one pending invitation per email (BR-14).

### Row-level security
- **`Invitation` (organisation side):** policy `invitation_current_org` allows every command when `organizationId = app.org_id`.
- **`Invitation` (invitee side):** policy `invitation_own_email` allows SELECT and UPDATE when `email = app.user_email`. This is how an invitee who belongs to no organisation sees and answers their own invitations (BR-21). `withUser` now also sets `app.user_email`, taken from the token.
- **`Membership`:** policies unchanged. When an invitation is accepted, the transaction binds `app.org_id` to the invitation's organisation, so the new membership passes `WITH CHECK`. This happens only after the code has checked, in the same transaction, that the invitation is pending, unexpired and addressed to the caller's email.

## Rules in code (pure functions in `organizations/domain/`)
- **`invitationExpiry(createdAt)`** returns createdAt + 72 h. **`isExpired(expiresAt, now)`** is true from exactly 72 h (AC-5: 71 h is fine, 72 h is expired).
- **`canManageMembers(member)`** is true for an active member who is admin or executive (BR-6, BR-8, BR-11, BR-16, BR-18).
- **`checkLastActiveAdmin(admins, change)`** refuses a change that would leave zero active admins (BR-5). Inactive admins are not counted.
- **`decideInvite(existing)`** gives `REFUSE_MEMBER`, `REFUSE_INACTIVE`, `REPLACE_PENDING` or `CREATE` (BR-12 to BR-14).

## Tokens and rights
- **(proposal)** The organisation token now carries `roles: { admin, executive }` and `status`, replacing `role`. Roles and status are read when the member chooses the organisation, so a change takes effect on the next choice (BR-7, AC-11, AC-17).
- `requireActiveMember(request)` refuses an inactive member's token on every organisation route except reading their own membership (BR-17).
- `requireManager(request)` is an active member who is admin or executive.
- REQ-001's `subscriptions` admin check now reads `roles.admin` instead of `role === 'ORG_ADMIN'`.

## Concurrency and duplicate requests
- **Two admins remove each other's admin role at the same time:** the role and status change transaction first locks the organisation's admin memberships with `SELECT ... FOR UPDATE`, then runs `checkLastActiveAdmin`. The second request then sees the first one's result and is refused (BR-5).
- **The same email invited twice at once:** the partial unique index lets one insert win. The other request retries once and replaces it, so the result is still one pending invitation (BR-14).
- **Accept and cancel at the same time:** both are conditional updates `WHERE status = 'PENDING'`. Only one succeeds; the other gets "invitation no longer pending".
- **Double-clicked accept:** the unique index on `Membership(userId, organizationId)` stops a second membership.

## Time
Expiry uses the database clock (`now()`), stored and compared in UTC (S1 of REQ-001).

## Decisions at G2 review (2026-11-23)
| # | Question | Decision |
| --- | --- | --- |
| T1–T5 | Technical proposals in this file | All accepted by the tech lead |
| S1 | What an inactive member sees after choosing the organisation, until REQ-005/006 | As proposed: a notice that the account is inactive, plus their own membership, and nothing else |
| S2 | Can a member change their own roles? | As proposed: yes, with the same rules as for anyone else. The last active admin still cannot drop the admin role |
