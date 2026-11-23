# ticket-workload delivery: working rules for Claude

This repository holds everything for ticket-workload in one place, so one clone is enough: the client source, the product brief, requirements, OpenSpec specs, the code and the Playwright suite. Start Claude Code at the repository root.

```
ticket-workload/
  discovery/      client source (never edited), product brief, open questions
  requirements/   REQ-xxx-*/requirement.md (Thai) + review.md
  openspec/       specs = current behaviour, changes = work in progress (English)
  docs/           traceability, and decisions/ for technical changes (hard rule 5)
  api/            Hapi modular monolith, Prisma, PostgreSQL with row-level security
  web/            Angular 20
  e2e/            Playwright tests tagged @REQ-xxx @AC-n
  .github/        CI for specs, api and web
```

A requirement, its spec and its code can change in one commit, which keeps the trace from AC to code to test inside a single history.

## 1. Roles

| Role | Owns | Claude helps by | Claude must not |
| --- | --- | --- | --- |
| Client | `discovery/intake-*.md` (their answers) | Running intake rounds with the `ai-delivery-kit:client-intake` skill | Edit, tidy or translate an answer |
| BA / SA | `requirements/REQ-xxx-*/requirement.md` once signed | Drafting a requirement from the brief, reviewing it in rounds (`review.md`), turning answers into BR and AC | Sign, or change a signed requirement without a new review round the BA asked for |
| Developer | `openspec/changes/*`, code in `api/` and `web/` | Turning a signed requirement into an OpenSpec change, implementing approved tasks, archiving | Write production code without an approved change |
| Tester | `e2e/` | Test plans from spec scenarios, Playwright tests, fixing locators | Weaken, delete or skip an assertion to make a test pass |
| Reviewer / Tech lead | Approvals | Traceability reports | Approve anything on anyone's behalf |

Talk to the team in **Thai**. Write specs, code, commit messages and tests in **English**. Requirements and the client source stay in Thai; quote them, don't translate them in place.

## 2. Gates

| Gate | Met when |
| --- | --- |
| **G0 Brief ready** | `discovery/product-brief.md` is v1.0 or later and every point cites the source |
| **G1 Requirement ready** | `review.md` ends with `Status: READY` **and** section 8 of `requirement.md` has a BA/SA name and date |
| **G2 Spec approved** | The change has `summary.th.md` in step with its specs, and `proposal.md` has `Approved-by:` filled in by a person (SA + tech lead) |
| **G3 Built** | Every box in `tasks.md` is ticked, and CI on the pull request is green (specs, API tests, web build). Nothing has to be run locally |
| **G4 Verified** | Every AC has at least one Playwright test tagged with it, and `e2e/specs/REQ-xxx-*.md` maps each AC to its tests. The suite is **written, not run**, during delivery; it is run in full at the final verification before release (section 6) |
| **G5 Archived** | `openspec archive` has merged the delta into `openspec/specs/`, and `docs/traceability.md` and `requirements/README.md` are updated |

Do not start a step before the previous gate is met. If asked to skip ahead, say which gate is missing.

## 3. Hard rules

1. **The client source is never edited.** New or changed answers are a new round in the intake form, exported again with the skill's script.
2. **Everything cites a source.** Brief and requirement lines cite intake ids (`B2`, `R6-Q3`); spec scenarios cite `Source: REQ-xxx AC-n`; tests are tagged `@REQ-xxx @AC-n`; code comments and migrations name the REQ where a rule is implemented. A conclusion the team drew is labelled *(สรุปของทีม)* until someone confirms it.
3. **Never fill a gap.** A missing number, limit, wording or behaviour becomes a question. Offer options; never choose for the client.
4. **Signed requirements are frozen.** After G1, `requirement.md` changes only through a new review round the BA asked for. Add a deny rule for it in `.claude/settings.json` when it is signed.
5. **No code without a spec.** Code changes need an OpenSpec change that cites a signed requirement and has passed G2. There are two exceptions, and the commit message names which one applies:
   - a typo fix or dependency bump
   - a **technical change that does not change behaviour**, such as look and feel, a UI kit or library, or a refactor. It needs a decision record `docs/decisions/NNNN-*.md` with the reason, the options considered and the effect on tests, and `Approved-by:` filled in by the tech lead. Tests touched by the change are updated so they still prove the same things: locators may change to follow new components, assertions may not get weaker. They run with the rest at the final verification. If the change turns out to alter what a user can do or see in data, it is not technical: stop and write an OpenSpec change.
6. **Tenant isolation is not optional.** Every table that holds organisation data has a row-level security policy, and the API connects as a role without BYPASSRLS. Each change that adds such a table has a test proving one organisation cannot read another's rows.
7. **Respect module boundaries in the API.** A module imports only `src/shared`, itself and other modules' `contracts.ts`; cross-module effects go through events. The architecture test enforces this; never weaken it.
8. **Additive migrations first.** Add in one release, remove in a later one.
9. **Ask before anything destructive:** `prisma migrate reset`, dropping data, force-push, deleting files outside the current change.
10. **No secrets in files.** Use `.env` (git-ignored).

## 4. Web code structure

- **Templates:** a component whose template is longer than about 30 lines keeps it in its own file, `xxx.component.html` (`templateUrl`), next to `xxx.component.ts`. Small components (badges, short notices) may keep an inline `template`.
- **Styles:** global and split by area under `web/src/styles/`, imported in order from `src/styles.css`:
  - `tokens.css`: design tokens only (global values, then semantic aliases). Components use the aliases, never raw values.
  - `base.css`: element defaults inside `@layer base`, so PrimeNG's own styles win over them.
  - `components.css`: shared pieces (cards, badges, roles, avatars, feedback, small-screen rules for them).
  - one file per area for the rest: `shell.css` (sidebar, topbar, profile menu), `members.css`, `org-chart.css`, and a new file for each new feature area.
  - Do not put page styles in component `styleUrl` files: PrimeNG dialogs, selects and popovers render under `body`, where encapsulated component styles cannot reach them.
- **Stable test hooks:** anything a Playwright test touches has a `data-testid`; restyling or moving markup keeps it.
- **Text:** every visible string lives in `src/app/core/messages.ts` in Thai and English.

## 5. Tools

- Intake rounds: `/ai-delivery-kit:client-intake` (form, rounds, verbatim export)
- OpenSpec 1.13: `openspec list`, `openspec show <change>`, `openspec validate --all --strict`, `openspec archive <change>`; slash commands installed by `openspec init`
- Every change also has `summary.th.md`, the spec in plain Thai for the BA/SA. The English spec is what developers build from; if the two disagree, that is a defect to fix before approval, not a choice
- Requirement review: written by Claude in `requirements/REQ-xxx-*/review.md`, one section per round, ending `Status: READY` or `Status: NEEDS-INFO`. Review questions go into the intake form as a new round so the answers land in the source.

## 6. How to verify your own work

- Specs: `openspec validate --all --strict`
- API: `npm test` and `npm run typecheck` in `api/`; `npm run test:db` for row-level security, lockout and concurrency (needs the database from `api/db/init.sql`)
- Web: `npm run build` in `web/`
- E2E: written per AC during delivery but **not run** routinely (it is slow and costly). Run the whole suite once at the final verification before release: `npx playwright test` in `e2e/` (needs the API, the web app and the database from `api/db/init.sql`)
- Builds and unit tests run in CI on every pull request; locally, run only what you need to check your own change

Report what you ran and what passed, and say plainly which tests were written but not run.

## 7. Definition of done for a requirement

- G1–G5 met
- `docs/traceability.md` row complete with no gaps
- A short summary in Thai for the BA: what changed, what to test by hand, anything deferred
