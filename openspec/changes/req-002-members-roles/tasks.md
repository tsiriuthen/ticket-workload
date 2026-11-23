# Tasks: req-002-members-roles

Do not start before `proposal.md` has `Approved-by:` filled in (G2).

## 1. api/
- [x] 1.1 Migration (REQ-002, additive):
  - `Membership.isAdmin`, `isExecutive`, `status`, `statusChangedAt`
  - enum value `OrgRole.MEMBER`
  - backfill `isAdmin` from `role`
  - `Invitation` table, its partial unique index and RLS policies (`invitation_current_org`, `invitation_own_email`)
- [x] 1.2 `withUser` also sets `app.user_email`; the organisation token carries `roles` and `status`; add `requireActiveMember` and `requireManager`; switch the `subscriptions` admin check to `roles.admin`
- [x] 1.3 `accounts/contracts.ts`: `userIdByEmail`, `profilesOf`
- [x] 1.4 `organizations` domain: `invitationExpiry`, `isExpired`, `canManageMembers`, `checkLastActiveAdmin`, `decideInvite`
- [x] 1.5 Domain unit tests:
  - [REQ-002][AC-5] 71 h fine, 72 h expired
  - [REQ-002][AC-7] who can invite
  - [REQ-002][AC-8][AC-9][AC-10] invite decisions
  - [REQ-002][AC-13][AC-14] last active admin
  - [REQ-002][AC-15] employee role cannot be removed
- [x] 1.6 Routes for invitations: `POST /invitations`, `GET /invitations` (pending, managers), `DELETE /invitations/{id}` (cancel), `GET /me/invitations`, `POST /me/invitations/{id}/accept`, `POST /me/invitations/{id}/decline`
- [x] 1.7 Routes for members: `GET /members`, `PATCH /members/{userId}/roles`, `POST /members/{userId}/inactivate`, `POST /members/{userId}/activate`
- [x] 1.8 Database tests:
  - [REQ-002][AC-1] to [AC-19] through the routes
  - concurrency: mutual admin removal, simultaneous invites, accept against cancel
  - RLS: invitations of A invisible under B; the invitee sees only their own
- [x] 1.9 `npm test`, `npm run typecheck` and `npm run test:db` green, and REQ-001 database tests still green

## 2. web/
- [x] 2.1 Members page: list (name, roles, email, phone, status), role toggles and inactivate/activate for managers, with last-admin and other errors shown
- [x] 2.2 Invite form and pending invitations list with cancel (managers only)
- [x] 2.3 Invitations with accept and decline on the no-organisation screen and the choose-organisation screen
- [x] 2.4 Inactive member notice after choosing the organisation (design open question 1)
- [x] 2.5 Thai and English text for all new screens and errors, and `npm run build` green

## 3. e2e
- [ ] 3.1 Test plan `e2e/specs/req-002-members-roles.md` from the scenarios
- [ ] 3.2 `e2e/tests/req-002-members-roles.spec.ts`, one test per AC tagged `@REQ-002 @AC-n`. AC-5 expiry is proved by unit and database tests (the server clock cannot move)
- [ ] 3.3 Run `npx playwright test`: REQ-002 all green, and REQ-001 still green (G4)
- [ ] 3.4 Add the REQ-002 section to `docs/traceability.md`
