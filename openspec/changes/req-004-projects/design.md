# Design: REQ-004 projects, project positions and the organisation code

Choices marked **(proposal)** are not dictated by the requirements. The tech lead accepts or changes them at G2.

**G2 review, 2026-11-23:** approved as proposed. The tech lead accepted T1–T7 and the SA accepted S1 and S2 as proposed (see the end of this file).

## Modules
- **`projects` (new module)** owns everything about projects: `Project`, `ProjectPosition`, `ProjectHistory`, `ProjectCodeCounter`, the rules and the routes. **(proposal T1)** A module of its own, not part of `organizations`, because REQ-005 to REQ-009 build on projects and it keeps `organizations` about people and structure.
- **`organizations`** keeps the organisation code (it is an organisation field) and the rule that a member is active. It offers, in `contracts.ts`:
  - `organizationCode(orgId)`: the current code, for generated project codes
  - `memberAccess(orgId, userId)`: `{ active, admin, executive }`, for the rights checks
  - `activeMemberIds(orgId, userIds)`: which of these users are active members, to validate positions
- **Event `organization.member-inactivated.v1`** from `organizations` when a member is made inactive (REQ-002 inactivate route), payload `{ organizationId, userId, actorUserId, at }`. `projects` subscribes, removes the member from every position of every project in that organisation, clears the owner where needed, and writes a history entry per project. **(proposal T2)** The removal is applied when the event is delivered (the outbox polls every second). Until then, reads hide positions whose member is no longer active (checked through `activeMemberIds`), so the screen is right at once even before the event lands.

## Data (additive migration)

| Table | Columns | Notes |
| --- | --- | --- |
| `Organization` | `code` text | Added nullable, backfilled, then `NOT NULL` with CHECK `code ~ '^[A-Z]{3,5}$'` (REQ-001 BR-21). New unique index on `(name, code)`. |
| `Project` (new) | `id`, `organizationId`, `code`, `name`, `description?`, `startDate` (date), `status` (`IN_DEVELOPMENT`, `ACTIVE`, `ON_HOLD`, `CLOSED`), `ownerUserId?`, `archivedAt?`, `createdBy`, `createdAt`, `updatedAt` | Unique `(organizationId, name)` and `(organizationId, code)`. `ownerUserId` is null only after the owner was made inactive (REQ-004 BR-13); the API requires it on create. |
| `ProjectPosition` (new) | `projectId`, `organizationId`, `userId`, `position` (`MANAGER`, `SENIOR`) | Primary key `(projectId, userId, position)`. The owner lives on `Project`, so "exactly one owner" is a column, not a count. |
| `ProjectHistory` (new) | `id`, `projectId`, `organizationId`, `at`, `actorUserId?`, `action`, `details` json | Actions: `CREATED`, `UPDATED`, `STATUS_CHANGED`, `OWNER_SET`, `POSITIONS_CHANGED`, `ARCHIVED`, `RESTORED`, `LEFT_BY_INACTIVE`. `details` holds what changed (old and new values). `actorUserId` is null for the system step on inactivation. |
| `ProjectCodeCounter` (new) | `organizationId`, `orgCode`, `year`, `next` | Primary key `(organizationId, orgCode, year)` for generated codes (REQ-004 BR-7). |

- **Row-level security:** every new table has `organizationId` and a policy `… USING / WITH CHECK ("organizationId" = current_setting('app.org_id', true))`, FORCE RLS, like `Team` (REQ-003). A test proves organisation B reads none of A's rows (REQ-004 AC-13).
- **Backfill of existing organisations (REQ-001 BR-21, R18-Q3):** the migration gives each existing organisation a code from the letters A–Z of its name, in capitals, first 5 letters, padded with `X` to at least 3. If that pair already exists, the last letter is replaced until it is free. **(proposal T3)** The data is sample data (R18-Q3), so a readable code is enough; admins can change it.
- **Dropping the old unique index on `Organization.name` (proposal T4):** the new rule (REQ-001 BR-14) allows two organisations with the same name, so the old index must go. That is a removal, which CLAUDE.md rule 8 normally puts in a later release. Proposal: drop it in this migration, because the new rule cannot work while it exists, and no code that will still run depends on it: the create route moves to the pair check in the same release.
- **Names:** trimmed at both ends before saving and comparing, otherwise exact, like organisation names (REQ-004 BR-5). **(proposal T5)** The same for a project code typed by a person: trimmed, otherwise exact, up to 30 characters; a name up to 200 characters. The requirement gives no limits, so these are proposals.

## Rules in code (pure functions, `projects/domain`)
- **`projectRights(access, project, userId)`** → `{ editDetails, editPositions, changeStatus, archive }` from the rights table (REQ-004 BR-3): details and positions for the creator, the owner and admins; status and archive for the owner, managers, admins and executives. Inactive members get nothing.
- **`nextStatus(current, action)`**: `PUBLISH` → `ACTIVE`, `HOLD` → `ON_HOLD`, `CLOSE` → `CLOSED` from any status; `REOPEN` → `IN_DEVELOPMENT` only from `CLOSED` (REQ-004 BR-14b, BR-15). Publish, Hold and Close from a closed project are allowed too, because R19-Q2 says every button works from every status (see SA question S1).
- **`canArchive(project)`**: only `CLOSED` and not archived; **`canRestore`**: only archived (BR-17). **(proposal T6)** An archived project's status cannot change until it is restored.
- **`generatedCode(orgCode, startDate, n)`**: `ABC-2026-0001` (BR-7).
- **`validOrgCode(text)`**: trims, turns to capitals, checks 3–5 letters A–Z (REQ-001 BR-21).
- **`opensTasks(status)`**: true for `IN_DEVELOPMENT` and `ACTIVE`, false for `ON_HOLD` and `CLOSED` (REQ-004 BR-14a). Not used until REQ-005, which will call it through `projects/contracts.ts`.

## API
| Route | Who | Notes |
| --- | --- | --- |
| `GET /projects?archived=false\|true` | active member | list with status, owner, managers, seniors, `ownerMissing` |
| `POST /projects` `{ name, startDate, ownerUserId, description?, code? }` | admin, executive | generates the code when absent |
| `GET /projects/{id}` | active member | details, positions, history |
| `PATCH /projects/{id}` `{ name?, description?, startDate?, code? }` | creator, owner, admin | name and code uniqueness checked; start date change keeps the code |
| `PUT /projects/{id}/owner` `{ userId }` | creator, owner, admin | active member only |
| `PUT /projects/{id}/positions` `{ managers: [userId], seniors: [userId] }` | creator, owner, admin | replaces both lists; active members only |
| `POST /projects/{id}/status` `{ action: PUBLISH \| HOLD \| CLOSE \| REOPEN }` | owner, manager, admin, executive | |
| `POST /projects/{id}/archive`, `POST /projects/{id}/restore` | owner, manager, admin, executive | |
| `POST /organizations` (existing) | logged-in user | now also `code` |
| `PATCH /organization/code` `{ code }` | admin | in `organizations` |

Errors: `PROJECT_NAME_TAKEN`, `PROJECT_CODE_TAKEN`, `PROJECT_NOT_FOUND`, `PROJECT_FORBIDDEN`, `PROJECT_NOT_CLOSED`, `PROJECT_ARCHIVED`, `POSITION_NOT_MEMBER`, `ORGANIZATION_CODE_INVALID`, `ORGANIZATION_NAME_CODE_TAKEN`; with Thai and English text in the web app.

## Concurrency and duplicates
- **Generated codes:** in one transaction, lock the counter row `(organizationId, orgCode, year)` (insert if missing, then `SELECT … FOR UPDATE`), take `next`, and skip a number already used by a typed code. The unique index on `(organizationId, code)` is the last guard: on a conflict the request is retried once.
- **Name or code races:** two creates with the same name both pass the check, one fails the unique index and gets `PROJECT_NAME_TAKEN`.
- **Positions and owner:** each change is one transaction that writes the positions and the history entry together. **(proposal T7)** Last write wins for two people editing the same project's positions at once; the history shows both.
- **Inactivation event:** the handler is idempotent (removing a position that is already gone does nothing), so a redelivered event is harmless.

## Web
- **Projects page** (sidebar item): tabs *Projects* and *Archive*; table with code, name, status tag, owner (warning tag when missing), start date; create dialog (PrimeNG form, owner select with search).
- **Project details:** fields, positions (owner, managers, seniors), status buttons shown by rights, history list; edit dialog.
- **Create organisation:** the code field; **Organisation settings** page for admins to change the code.
- Styles in `src/styles/projects.css`; templates in `.html` files (CLAUDE.md section 4).

## Questions for the SA
| # | Question | Proposal |
| --- | --- | --- |
| S1 | R19-Q2 says every status button works from every status. Should Publish or Hold work on a closed project too, or only Reopen? | Allow them (as answered); Reopen stays as the way back to in development |
| S2 | Can a member in a project position be the same person in two positions (owner and manager)? | Allow it; nothing in the requirement forbids it |

## Decisions at G2 review (2026-11-23)
| # | Question | Decision |
| --- | --- | --- |
| T1–T7 | Technical proposals in this file | All accepted by the tech lead, including T4 (drop the old unique index on organisation names in this migration, an exception to CLAUDE.md rule 8) |
| S1 | Publish or Hold on a closed project | As proposed: allowed, every button works from every status (R19-Q2); Reopen returns a closed project to in development |
| S2 | One person in two positions of the same project | As proposed: allowed |

## Implementation notes (G3, 2026-11-23)
Small choices made while coding, inside what the requirements and the decisions above allow:

| # | Note |
| --- | --- |
| I1 | The organisation-code check (`normaliseOrganizationCode`) lives in `organizations/domain/organization-input.ts`, next to the other organisation inputs, not in `projects/domain`; projects only needs the current code, through `organizationCode()`. |
| I2 | Name and code are checked explicitly before a project is written (`assertFree`), so the error says which one is taken; the unique indexes remain the guard against races (a race returns `PROJECT_NAME_TAKEN`). |
| I3 | The migration lifts FORCE ROW LEVEL SECURITY on `Organization` only around the code backfill, then restores it, because the migration role is otherwise bound by the policies like the API. |
| I4 | `PUT /projects/{id}/positions` replaces managers and seniors together; the owner has its own route. The web saves the owner first, then the lists. |
| I5 | A status action that leads to the same status (for example Hold on a project already on hold) succeeds without a history entry. |
| I6 | Project start dates are stored as dates without time, so the year in the generated code never depends on a time zone. |
| I7 | The create-organisation template grew past 30 lines with the code field, so it moved to `create-organization.component.html` (CLAUDE.md section 4). |
