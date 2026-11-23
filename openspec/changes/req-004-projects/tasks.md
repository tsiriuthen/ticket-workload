# Tasks: req-004-projects

Do not start before `proposal.md` has `Approved-by:` filled in (G2).

## 1. api/
- [x] 1.1 Migration (REQ-004, REQ-001 v5, additive except T4):
  - `Organization.code`: add, backfill existing organisations (T3), `NOT NULL`, CHECK `^[A-Z]{3,5}$`, unique `(name, code)`; drop the unique index on `name` (T4)
  - `Project`, `ProjectPosition`, `ProjectHistory`, `ProjectCodeCounter` with RLS on `organizationId` and the unique indexes in design.md
- [x] 1.2 `organizations`: code on create (validation, pair uniqueness, `ORGANIZATION_NAME_CODE_TAKEN`), `PATCH /organization/code` for admins, `contracts.ts` (`organizationCode`, `memberAccess`, `activeMemberIds`), event `organization.member-inactivated.v1` from the inactivate route
- [x] 1.3 `projects/domain`: `projectRights`, `nextStatus`, `canArchive`, `canRestore`, `generatedCode`, `validOrgCode`, `opensTasks`, with unit tests tagged `[REQ-004][AC-n]` (AC-6, AC-10, AC-11, AC-12, AC-14, AC-15, AC-16, AC-17)
- [x] 1.4 `projects` routes in design.md, the counter with row lock, history on every step
- [x] 1.5 Subscriber for `organization.member-inactivated.v1` (idempotent) and the read-time filter of inactive members (T2)
- [x] 1.6 Database tests: REQ-004 AC-1 to AC-17, REQ-001 AC-12, AC-14, AC-19, RLS (AC-13), concurrent generated codes, concurrent duplicate names
- [ ] 1.7 Architecture test: `projects` reaches `organizations` only through `contracts.ts`; CI green on the pull request (G3)

## 2. web/
- [x] 2.1 Create organisation: code field with the 3–5 letters rule; Organisation settings page for admins to change the code
- [x] 2.2 Projects page: tabs Projects / Archive, table, owner-missing warning, create dialog
- [x] 2.3 Project details: positions, status buttons by rights, archive and restore, history, edit dialog
- [x] 2.4 Sidebar item, Thai and English text for all screens and errors, `src/styles/projects.css`, templates in `.html` files

## 3. e2e (written per AC, run at final verification: CLAUDE.md G4)
- [x] 3.1 Test plan `e2e/specs/req-004-projects.md` mapping AC-1 to AC-17 to tests
- [x] 3.2 `e2e/tests/req-004-projects.spec.ts`, one test per AC tagged `@REQ-004 @AC-n`
- [x] 3.3 Update REQ-001 tests for the organisation code (AC-12, AC-14, new AC-19) and `api.createOrg` in the helpers
- [ ] 3.4 Add the REQ-004 section and the REQ-001 v5 rows to `docs/traceability.md`
