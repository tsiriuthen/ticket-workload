# 0002 UI polish: app shell, profile menu and the Members page

- Type: technical change, no change in behaviour (CLAUDE.md hard rule 5, second exception)
- Date: 2026-11-23
- Branch: `ui/polish` (from `develop`)
- Builds on: [0001 PrimeNG and design tokens](0001-primeng-ui-kit.md)
- Approved-by: Tarathep Siriuthen (Tech lead) 2026-11-23

## Why
After 0001 the product owner reviewed the live app and asked for a round of quick layout changes ("vibe" first, written up afterwards) before REQ-004, so that the coming screens start from the final shell.

## Decision
**App shell**
- **Sidebar menu** instead of top links, with PrimeIcons (`primeicons` 7.0). It starts as a 64 px icon rail; the toggle next to the logo opens it as a 232 px flyout over the content, with a light backdrop. Choosing a menu item or clicking outside closes it. The page content never moves or resizes when the sidebar opens or closes. On phones it is a horizontal strip at the top.
- **Topbar**: organisation switcher and language as PrimeNG selects (organisation with a building icon; language with a flag and the language's own name, ไทย / English, flags drawn as inline SVG because Windows does not render flag emoji). A **profile avatar** on the right opens a menu with the user's name, email and organisation, *Profile settings* (shown disabled, "soon": there is no requirement for it yet) and *Log out*.

**Members page**
- The invite form is a compact panel at the top. Admins and executives switch between **Members** and **Pending invitations** with tabs that show counts; after an invitation is sent the pending tab opens.
- The table shows name (with admin/executive badges under it; the employee badge is not repeated in the list because every member has it), status, team and hours per day.
- **Contact details** (email, phone) are no longer in the table. Clicking a name opens a read-only details dialog for every member.
- **Editing** moves to a dialog opened from a pencil icon (admins and executives): roles, hours per day, and *End employment* / make active again. Roles and hours are saved together with *Save*; ending or restoring employment acts at once. A refusal from the API keeps the dialog open with the message and the stored values.
- Wording: the inactivate button reads "สิ้นสุดการเป็นพนักงาน" / "End employment".

**OrgChart page**: create-team and "No team yet" sit in a right-hand column next to the chart (one column below 1024 px).

## Behaviour
No requirement, business rule or API changed. Two presentation points the BA should know about:
- **REQ-002 BR-19 / AC-18** (every member sees name, roles, email, phone and status): still true, but email and phone are now one click away in the details dialog instead of in the list. If the client wants to restrict who sees contact details, that is a rule change and needs a review round on REQ-002.
- **Role and hours changes** are applied when *Save* is pressed in the dialog instead of on each tick. The rules (last active admin, hours 1–24, heads stay until replaced) are unchanged.

## Effect on tests
- Full Playwright suite: 52/52 passed. Web unit tests 5/5; web build green.
- Locators changed to follow the new screens: log out through the profile menu; language and organisation through `pick()`; member changes through new helpers `openEdit()` / `saveEdit()`; pending invitations through `openPendingTab()`; hours read from `hours-text-…` in the table. REQ-002 AC-18 now opens the details dialog and checks email, phone, the employee role and status there. No assertion was weakened.
- The first run of the new shell failed five REQ-003 tests because the open sidebar covered the left of the content at 1280 px. That was a real usability problem, fixed by the icon-rail-plus-flyout design above, not by changing tests.

## Bundle size
The initial bundle is 743 kB raw (167 kB transferred): the topbar now uses PrimeNG components on every page, which brings the theme engine into the first load. The warning budget in `web/angular.json` moves from 500 kB to 800 kB; the error limit stays at 1 MB.

## Follow-ups
- A requirement for profile settings (name, phone, password), likely with REQ-012, before the menu item is enabled.
- Signup's country select and the change-package select are still native `<select>`s.
