Source: REQ-004 ([requirement](../../../requirements/REQ-004-projects/requirement.md), review status READY in round 6, signed 2026-11-23) and REQ-001 v5 ([requirement](../../../requirements/REQ-001-org-signup/requirement.md), review rounds 5–6 READY, re-signed 2026-11-23)

# Proposal: projects, project positions and the organisation code

## Why
Every Task must be opened in a project (D3 → REQ-005), so projects come first. Projects are shared by the whole organisation, carry an owner, managers and seniors, move through statuses, keep a history and are archived instead of deleted. Generated project codes start with the organisation's code, which is new: REQ-001 v5 adds it to organisation creation.

## What Changes
- **Projects (new capability `projects`):**
  - Executives and admins create projects with a name, a start date and a Project Owner; description and code are optional.
  - Without a code, the system generates `<ORG>-<YEAR>-<NNNN>` (year of the start date, numbered per organisation code and year).
  - Name and code are unique within the organisation; the code can be changed later.
  - Every active member sees every project; archived projects are in a separate archive list.
  - Positions: one Project Owner, any number of Project Managers and Project Seniors, all members of the organisation, information only.
  - A member made inactive leaves every position; a project without an owner shows a warning until a new owner is set.
  - Statuses: in development (new projects), active, on hold, closed, through Publish, Hold, Close and Reopen.
  - Archive only closed projects; restore them; every step is recorded in the project's history.
- **Organisations (modified):**
  - Creating an organisation also takes an organisation code: 3 to 5 English letters, stored in capitals.
  - The pair of organisation name and code must be unique, so two organisations may share a name if their codes differ.
  - Admins can change the code later; codes already generated stay as they are.

## Coverage of the requirements

### REQ-004 v6
| Item | Covered by (capability: requirement → scenario) |
| --- | --- |
| BR-1 projects belong to the organisation, not a team | projects: Seeing projects → AC-8 |
| BR-2 all members see all projects; archived in archive list; isolation | projects: Seeing projects → AC-8; Archiving → AC-12; Isolation → AC-13 |
| BR-3 who may do what (rights table) | projects: Creating → AC-2; Editing details → AC-6; Positions → AC-7, AC-9; Statuses → AC-10 |
| BR-4 required and optional fields | projects: Creating → AC-1, AC-3 |
| BR-5 unique name in the organisation | projects: Name and code → AC-4 |
| BR-6 unique, editable code | projects: Name and code → AC-4, AC-5 |
| BR-7 generated code format, year, numbering | projects: Generated codes → AC-1, AC-14, AC-16 |
| BR-8, BR-8a, BR-8b organisation code, change, existing organisations | organizations: Organisation code → AC-15 (REQ-001 AC-19); projects: Generated codes → AC-14 |
| BR-8c change to REQ-001 | organizations (modified) |
| BR-9 one owner, required | projects: Positions → AC-7, AC-3 |
| BR-10 many managers | projects: Positions → AC-7 |
| BR-11 Project Senior | projects: Positions → AC-7 |
| BR-12 positions are information only | projects: Positions (no extra rights) → AC-7 |
| BR-13 inactive members leave positions; owner warning | projects: Inactive members leave positions → AC-9 |
| BR-14, BR-14a statuses; which statuses allow new Tasks | projects: Statuses → AC-1, AC-10, AC-17 (Task blocking enforced in REQ-005) |
| BR-14b status buttons | projects: Statuses → AC-17 |
| BR-15 reopen → in development | projects: Statuses → AC-11 |
| BR-16 closing with open Tasks | out of this change: enforced by REQ-005 (no Tasks yet) |
| BR-17 archive only closed; restore | projects: Archiving → AC-12 |
| BR-18 history of every step | projects: History → AC-10, AC-17 |
| AC-1 … AC-17 | one scenario each, marked `Source: REQ-004 AC-n` |

### REQ-001 v5 (organisation code)
| Item | Covered by |
| --- | --- |
| BR-12 code required at creation | organizations: Creating an organisation (modified) → REQ-001 AC-12 |
| BR-14 name and code pair unique | organizations: Organisation names (modified) → REQ-001 AC-14 |
| BR-21 3–5 English letters, capitals; admins change it later | organizations: Organisation code (added) → REQ-001 AC-19; REQ-004 AC-14 |

## Impact
- **api/:**
  - new module `projects` (Project, ProjectPosition, ProjectHistory, ProjectCodeCounter, all with RLS)
  - `organizations`: `Organization.code`, name-and-code uniqueness, change-code route, `contracts.ts` lookups, and an outbox event when a member is made inactive
  - additive migration with a backfill of codes for the existing sample organisations
- **web/:** Projects page (list, archive list, create, details with positions, statuses and history, edit); organisation code on the create-organisation form; organisation settings for admins to change the code
- **e2e/:** `req-004-projects.spec.ts` and updates to REQ-001 organisation creation, written per AC and run at final verification (CLAUDE.md G4)

## Out of scope (from the requirement)
- Opening Tasks and Tickets in a project, blocking new Tasks in on-hold or closed projects, and closing open Tasks when a project is closed → REQ-005
- The Outsource team (R16-Q1 "later")
- Rights of positions over work, such as a Project Senior deciding instead of a head (R15-Q7, R15-Q8)
- Maximum number of projects per package → REQ-011

Approved-by: Tarathep Siriuthen (SA, Tech lead) 2026-11-23
