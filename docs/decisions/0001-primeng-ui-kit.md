# 0001 UI kit and design tokens: PrimeNG 20 on a token-based stylesheet

- Type: technical change, no change in behaviour (CLAUDE.md hard rule 5, second exception)
- Date: 2026-11-23
- Branch: `try/design-skills`
- Approved-by: Tarathep Siriuthen (Tech lead) 2026-11-23

## Why
The web app was built screen by screen with hand-written CSS. Spacing, type sizes and colours drifted, the OrgChart and Members screens were hard to scan (form controls outweighed names, the member table wrapped word by word), and the coming requirements need components that are costly to build well by hand: sortable and filterable tables (REQ-005), date pickers, charts and dashboards (REQ-007).

## Decision
1. **Design tokens** in `web/src/styles.css`, in three tiers (global values → semantic aliases → components). The scales follow the designer-skills guidance (spacing on a 4 px base; type scale 12/14/16/20/24/32; WCAG AA contrast). The font is IBM Plex Sans Thai with line height 1.6 for Thai.
2. **PrimeNG 20.4** (MIT) with a preset in `web/src/app/core/theme.ts`, built on Aura with our indigo primary, slate surfaces and radii. Our element defaults sit in `@layer base` so PrimeNG component styles take precedence.
3. **Where PrimeNG is used now:**
   - OrgChart: a teams diagram (`p-organizationchart`) above the detailed team cards, and `p-select` with search for heads, parents and moving members
   - Members: `p-table` with sort by name; name, email and phone in one cell
   - Buttons and text inputs on every page (`pButton`, `pInputText`) on the native elements
4. **Not changed:** the organisation switcher, the signup country select and the change-package select stay native `<select>` elements, styled to match. Dark mode is off.

## Options considered
| Option | Result |
| --- | --- |
| Design tokens and CSS only, no library | Tried first on the same branch. Clear improvement, but the dense member table and select-heavy OrgChart still needed component work |
| Tailwind CSS | Styling only; tables, selects with search, date pickers and charts would have to be built or added separately |
| Angular Material | Stable, but a Google look and no organisation chart |
| **PrimeNG** | Chosen: the components the coming REQs need, themable to our tokens. Cost: some e2e locators change, and major upgrades have broken APIs before (v17 to v18) |

## Behaviour
No requirement, business rule or API changed. Screens show the same data and allow the same actions. One presentation change: on Members, email and phone are shown under the name instead of in their own columns (REQ-002 AC-18 still shows all of them).

## Effect on tests
- Full Playwright suite: 52/52 passed, twice.
- REQ-003 tests drive `p-select` through a new helper `pick()` (open, then click the option), and read the selected value from `data-value` instead of the native select value. Same assertions.
- REQ-001 AC-2 expects the new green and red of the password checklist. It still checks the exact colours; the old green (#1f8a4c, about 4.2:1 on white) fell short of WCAG AA for small text.
- Web build green; API untouched.

## Follow-ups
- Move the three remaining native selects to `p-select` when their screens are next touched.
- Dark mode, if the client asks for it.
