Source: REQ-002 ([requirement](../../../requirements/REQ-002-members-roles/requirement.md), review status READY in round 3, signed 2026-11-23)

# Proposal: invite members, roles and inactive members

## Why
After REQ-001 an organisation has only its creator. Other users "wait for an invitation", but nobody can invite yet. The client wants admins and executives to bring people in by email, give them roles, take people out of work without losing their history, and never leave an organisation without an active admin.

## What Changes
- **Invitations:** an admin or executive enters an email and optional extra roles. No email is sent. The invitee sees the invitation after signing up or logging in with that email, then accepts or declines. Invitations expire after 72 hours and can be cancelled. Inviting the same email again replaces a pending invitation. Inviting a current member, or an inactive one, is refused.
- **Roles:** every member is an employee. Admin and executive are extra roles that admins and executives can add or remove, the admin role included. A changed role takes effect the next time the member chooses the organisation. An organisation always keeps at least one active admin.
- **Inactive:** members are never removed, only made inactive or active again. An inactive member can do nothing in the organisation.
- **Member list:** every member sees every member's name, roles, email, phone and status.
- **No-organisation screen:** it now also lists the user's pending invitations.

## Coverage of the requirement

| Item | Covered by (capability: requirement → scenario) |
| --- | --- |
| BR-1 everyone is an employee; admin/executive added | members: Roles → AC-1, AC-15 |
| BR-2 team head comes from the OrgChart | out of scope (REQ-003) |
| BR-3 several roles | members: Roles → AC-11 |
| BR-4 admins and executives change roles, admin role included | members: Roles → AC-11, AC-12 |
| BR-5 at least one active admin | members: Always an active admin → AC-13, AC-14 |
| BR-6 executive powers in this release | members: Inviting members → AC-7; Cancelling → AC-6; Roles → AC-12; Inactive members → AC-17 |
| BR-7 role change takes effect on the next organisation choice | members: Roles → AC-11; Inactive members → AC-17 |
| BR-8 invite by email with roles, no email sent | members: Inviting members → AC-1, AC-7 |
| BR-9 invitee sees, accepts or declines | members: Answering an invitation → AC-2, AC-3, AC-4 · organizations: Users without an organisation (modified) |
| BR-10 72-hour expiry | members: Invitation expiry → AC-5 |
| BR-11 admins and executives cancel | members: Cancelling an invitation → AC-6 |
| BR-12 inviting a member is refused | members: Repeated invitations → AC-8 |
| BR-13 inviting an inactive member is refused | members: Repeated invitations → AC-9 |
| BR-14 re-invite replaces a pending invitation | members: Repeated invitations → AC-10 |
| BR-15 admins and executives see pending invitations | members: Inviting members → AC-1 |
| BR-16 no removal, inactive instead | members: Inactive members → AC-16 |
| BR-17 inactive can do nothing | members: Inactive members → AC-16 |
| BR-18 reactivation by admin or executive | members: Inactive members → AC-17 |
| BR-19 everyone sees the full member list | members: Member list → AC-18 |
| BR-20 user limits per package | out of scope (REQ-011) |
| BR-21 isolation | members: Isolation of members and invitations → AC-19 |
| AC-1 … AC-19 | one scenario each, marked `Source: REQ-002 AC-n` |

## Impact
- **api/**
  - `organizations` module: invitations, roles, inactive, member list, last-admin guard
  - `accounts` module: a contract for user profiles and lookup by email
  - additive migration
  - tokens carry roles and status
- **web/:** members page (list, invite, pending invitations, roles, inactive); invitations on the no-organisation and choose screens; Thai and English text
- **e2e/:** `req-002-members-roles.spec.ts`

## Out of scope (from the requirement)
- Sending invitation emails → REQ-012
- Teams, team heads, who is under whom, heads inviting into their team → REQ-003
- Inactive members viewing their past work → with REQ-005/006
- Exporting one's own work (future Report, outside E1)
- Features that use each role (projects, approvals, dashboard) → REQ-004 to REQ-007
- Other executive powers → later
- User limits per package → REQ-011
- Limiting who sees which member data → may change later

Approved-by: Tarathep Siriuthen (SA, Tech lead) 2026-11-23
