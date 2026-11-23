Source: REQ-003 ([requirement](../../../requirements/REQ-003-org-chart/requirement.md), review status READY in round 3, signed 2026-11-23)

# Proposal: OrgChart, team heads and working hours per day

## Why
Approvals (REQ-005) and overload (REQ-007) need to know who reports to whom and how many hours each person works a day. The client wants teams in any number of levels, one head per team, heads who invite people straight into their team, and a chart everyone can see.

## What Changes
- **Teams:** admins and executives create, rename, move and delete teams in any number of levels. Every team has a head, chosen when it is created. A team can only be deleted when it has no members and no sub-teams.
- **Heads:**
  - A person heads at most one team.
  - A head is an ordinary member of the parent team. When someone from another team is made head, they move there automatically.
  - A top-level head belongs to no team and reports to the executives.
  - A head cannot be made inactive, or moved to another team, until the team has a new head.
- **Who reports to whom:**
  - a member reports to their team's head
  - a member without a team reports to the person who invited them, or who reactivated them
  - a head reports to the head of the parent team
- **Team membership:** one team per member. Admins and executives move members, and work in progress keeps its state. Inactive members leave their team; when reactivated they have no team.
- **Heads invite:** a team head can invite people straight into their team, with the employee role only and without anyone's approval.
- **Working hours per day:** set per member by admins and executives, an integer from 1 to 24, default 8.
- **Chart:** every member sees the whole chart.

## Coverage of the requirement

| Item | Covered by (capability: requirement → scenario) |
| --- | --- |
| BR-1 unlimited levels | org-chart: Teams → AC-1 |
| BR-2 admins and executives manage teams | org-chart: Teams → AC-1, AC-2 |
| BR-3 a team always has a head | org-chart: Teams → AC-1, AC-2 |
| BR-4 delete only empty teams | org-chart: Teams → AC-3 |
| BR-5 one head per team, one team per head, change of head | org-chart: Team heads → AC-5, AC-6 |
| BR-6 head sits in the parent team, moved there automatically | org-chart: Team heads → AC-4 |
| BR-7 top-level head reports to any executive | org-chart: Who reports to whom → AC-7 |
| BR-8 head of a head is the parent team's head | org-chart: Team heads → AC-4; Who reports to whom → AC-7 |
| BR-9 head cannot be made inactive or moved before a new head | org-chart: Heads stay until replaced → AC-8 |
| BR-10 one team per member | org-chart: Team membership → AC-10 |
| BR-11 no team → reports to the inviter until placed | org-chart: Who reports to whom → AC-9 |
| BR-12 moving members; work keeps its state | org-chart: Team membership → AC-10 |
| BR-13 heads invite into their team, employee role only | members: Inviting members (modified) → AC-11 |
| BR-14 inactive leaves the team; reactivated → no team, reports to the reactivator | org-chart: Inactive members leave their team → AC-12 |
| BR-15 hours per day 1–24, default 8 | org-chart: Working hours per day → AC-13 |
| BR-16 everyone sees the whole chart | org-chart: Chart for everyone → AC-14 |
| BR-17 isolation | org-chart: Isolation of the chart → AC-15 |
| AC-1 … AC-15 | one scenario each, marked `Source: REQ-003 AC-n` |

## Impact
- **api/**
  - `organizations` module: `Team` table, team and head rules, who-reports-to-whom, membership team and hours, heads inviting
  - additive migration with RLS
  - REQ-002 inactivate/activate and accept now update the team fields
- **web/:** OrgChart page (tree, heads, members, members without a team with their head) with management controls for admins and executives; hours per day on the members page; heads see the invite form on Members
- **e2e/:** `req-003-org-chart.spec.ts`

## Out of scope (from the requirement)
- Approvals by heads, and who approves the work of someone who moved team → REQ-005
- Head dashboards, what upper heads see beyond the chart, overload → REQ-007
- Sending invitation emails → REQ-012

Approved-by: Tarathep Siriuthen (SA, Tech lead) 2026-11-23
