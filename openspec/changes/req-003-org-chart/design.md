# Design: REQ-003 OrgChart, team heads and working hours per day

Choices marked **(proposal)** are not dictated by the requirement. The tech lead accepts or changes them at G2.

**G2 review, 2026-11-23:** approved as proposed. The tech lead accepted every proposal (T1–T4 in summary.th.md), and the SA accepted both open questions as proposed (S1, S2; see the end of this file).

## Module
Everything lives in `organizations`, which already owns `Membership` and `Invitation`: teams are organisation structure. No new contracts or events are needed in this change. REQ-005 will need "who is the head of X", and **(proposal)** gets it through a function `organizations/contracts.ts: headsOf(userId)`, added with REQ-005.

## Data (additive migration)

| Table | Column | Note |
| --- | --- | --- |
| `Team` (new) | `id`, `organizationId`, `name`, `parentId` (null = top level), `headUserId`, `createdAt` | RLS `team_current_org` on `organizationId`. Unique `(organizationId, headUserId)`: one team per head (BR-5). FK `parentId` → `Team.id` |
| `Membership` | `teamId` (null = no team) | the team the member belongs to (BR-10) |
| `Membership` | `reportsToUserId` (null) | head for someone without a team: the inviter or the reactivator (BR-11, BR-14) |
| `Membership` | `hoursPerDay` int, default 8, CHECK 1–24 | BR-15 |
| `Invitation` | `teamId` (null) | set when a head invites, so the person joins that team (BR-13) |

Existing members get `hoursPerDay = 8`, and `teamId` and `reportsToUserId` stay null. **(proposal)** Existing members without a team, who had no inviter recorded (REQ-001 creators), report to the executives, like a top-level head.

## Who reports to whom (pure function `domain/org-chart.ts: headOf`)
```
if member.teamId:            head = team(member.teamId).headUserId     // team member, including a head sitting in the parent team
else if member heads a team: head = ALL active executives              // top-level head (BR-7)
else:                        head = member.reportsToUserId ?? ALL active executives
```
A head is an ordinary member of the parent team (`teamId = parentId`), so "a head reports to the parent team's head" (BR-8) needs no extra rule.

## Rules in code (pure functions)
- **`canDeleteTeam(team, memberCount, childCount)`** (BR-4)
- **`wouldCreateCycle(teamId, newParentId, parents)`:** a team cannot move under itself or one of its sub-teams.
- **`placeHead(person, team)`:** returns the new `teamId` for the head, which is `team.parentId` (BR-6). It is refused when the person already heads another team (BR-5).
- **`canLeaveOrBeInactive(member)`:** refused while they head a team (BR-9).
- **`validHours(n)`:** an integer from 1 to 24 (BR-15).

## Changes to REQ-002 behaviour
- **Accept:** sets `teamId = invitation.teamId` and `reportsToUserId = invitation.invitedBy`.
- **Inactivate:** refused while the member heads a team (BR-9). Otherwise it sets `teamId = null` (BR-14).
- **Activate:** sets `teamId = null` and `reportsToUserId = actor` (BR-14).
- **Invite:** allowed for admins and executives as before, and also for an active head of a team. A head's invitation must not carry the admin or executive role, and gets `teamId = their team` (BR-13).

## API
| Route | Who | Note |
| --- | --- | --- |
| `GET /org-chart` | active member | teams with head and members, members without a team with their head, hours per day |
| `POST /teams` `{ name, parentId?, headUserId }` | admin or executive | head required (BR-3) |
| `PATCH /teams/{id}` `{ name?, parentId? }` | admin or executive | rename or move. On a move, the head moves to the new parent team, or to no team at the top level (see S1) |
| `PUT /teams/{id}/head` `{ userId }` | admin or executive | BR-5, BR-6 |
| `DELETE /teams/{id}` | admin or executive | BR-4 |
| `PUT /members/{userId}/team` `{ teamId \| null }` | admin or executive | BR-9, BR-12 |
| `PUT /members/{userId}/hours` `{ hoursPerDay }` | admin or executive | BR-15 |

## Concurrency
Every change to the tree runs inside a transaction holding a per-organisation lock, `pg_advisory_xact_lock(hashtext(orgId))`. This covers creating, moving, deleting a team, changing a head and moving a member. Two moves at the same time therefore cannot build a cycle, and two "make X head" requests cannot both pass the one-team-per-head check. The unique index on `(organizationId, headUserId)` backs the second rule.

## Decisions at G2 review (2026-11-23)
| # | Question | Decision |
| --- | --- | --- |
| T1–T4 | Technical proposals in this file | All accepted by the tech lead |
| S1 | Where a moved team's head goes | As proposed: to the new parent team, or to no team when the team becomes top-level (same rule as R14-Q3) |
| S2 | Members without a team on the chart | As proposed: a separate "No team yet" section, each with their head |

## Implementation notes (G3, 2026-11-23)
Small choices made while coding, inside what the requirement and the decisions above allow:

| # | Note |
| --- | --- |
| I1 | A head who is also an admin or executive invites as an admin or executive (roles allowed, no team), as the modified members spec says "a head who is neither". |
| I2 | A head who is neither sees the invite form on Members but not the pending list, and cannot cancel invitations: that stays with admins and executives (REQ-002 BR-11, BR-15). |
| I3 | The chart lists active members only. Inactive members have no team (BR-14), and they stay listed on Members. |
| I4 | A member who is inactive cannot be placed in a team or made head (`MEMBER_INACTIVE`, 409): make them active first. |
| I5 | Accepting an invitation whose team has since been deleted joins with no team; the person then reports to the inviter (BR-11). |
| I6 | Every status change (inactivate, activate) and every accept also takes the per-organisation lock, before the admin row locks, so the lock order is the same everywhere. |
| I7 | Error codes: `TEAM_NOT_FOUND`, `TEAM_NOT_EMPTY`, `TEAM_CYCLE`, `ALREADY_HEADS_A_TEAM`, `HEAD_MUST_BE_REPLACED`, `HEAD_INVITES_EMPLOYEE_ONLY`, `INVALID_HOURS`, with Thai and English text in the web app. |
