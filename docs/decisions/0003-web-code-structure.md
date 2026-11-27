# 0003 Web code structure: template files and styles split by area

- Type: technical change, no change in behaviour (CLAUDE.md hard rule 5, second exception)
- Date: 2026-11-23
- Branch: `refactor/split-templates` (from `develop`)
- Approved-by: Tarathep Siriuthen (Tech lead) 2026-11-23

## Why
After 0001 and 0002 the large pages kept their HTML inside the TypeScript file (the Members and OrgChart components were each hundreds of lines, half of it template), and `styles.css` had grown to about 520 lines with three rounds of sidebar overrides on top of each other. That made both people and the AI read more than they need for each change, and editing templates inside a TypeScript string kept tripping over backticks and `${}`.

## Decision
1. **Templates longer than about 30 lines live in `xxx.component.html`** next to the component. Moved: `app`, `members`, `org-chart`, `signup`, `trial-status`. Small components keep an inline template (`create-organization` is 27 lines; badges, notices and short screens stay as they are).
2. **Global styles split by area** under `web/src/styles/`, imported in this order from `src/styles.css`: `tokens.css`, `base.css` (element defaults in `@layer base`), `components.css`, `shell.css`, `members.css`, `org-chart.css`. New feature areas get their own file.
3. **Not component `styleUrl` files**, although that was the first idea: PrimeNG renders dialogs, select panels and popovers under `body`, outside the component, where Angular's encapsulated component styles cannot reach them. Area files are global, so they style both.
4. The rule is in CLAUDE.md section 4 *Web code structure*, so every later change follows it.

## Clean-up in the same change
- The sidebar rules from three rounds (grid, then collapsible, then floating) are folded into one final set; the same rendering.
- Rules for markup that no longer exists are dropped: the old organisation `<label class="tenant">`, the old language buttons, `table.members`, `td.manage`, `select.inline`, `.table-wrap`, `.grid`, `.page-head`, `.pager`, `.banner`, `.total`, `.num`, `span.row`, `.badge[data-status]`.
- **One real fix:** on phones the OrgChart page was wider than the screen (390 px phone, 716 px page), because the diagram stretched the single grid column. The narrow layout now uses `minmax(0, 1fr)` and grid items may shrink; the page is 390 px wide.

## Effect on tests
- Full Playwright suite 52/52 before the mobile fix. After the fix and a dev-server restart, one run had 51/52: REQ-001 AC-9 (login resets the failed-attempt counter) failed once, then passed 3/3 on its own. Its error report was overwritten, so the cause is not confirmed; it was the first test after the restart. Nothing in this change touches login. Web build green; web unit tests unchanged.
- Screenshots of login, status, OrgChart and Members at 1280 px with the old and the new stylesheet are byte-identical. The phone OrgChart differs only by the overflow fix above.

## Note for developers
The Angular dev server did not pick up edits to the files under `src/styles/` until it was restarted (it does pick up edits to `src/styles.css` itself). If a style change does not show, restart `npm start` before debugging.
