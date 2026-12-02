# 0004 UI polish: detail pages, form hints, links, breadcrumbs and sidebar motion

- Type: technical change, no change in behaviour (CLAUDE.md hard rule 5, second exception)
- Date: 2026-12-02
- Branch: `feature/ui-checking` (from `develop`), commits `9697d6a`, `aeb5fe8`
- Builds on: [0002 UI polish](0002-ui-polish-shell-and-members.md), [0003 Web code structure](0003-web-code-structure.md)
- Approved-by: Tarathep Siriuthen (Tech lead) 2026-12-02

## Why
After the v1.1.0 release the product owner went through the running app and asked for a round of quick look-and-feel changes ("vibe" first, written up afterwards, as in 0002). Each item below came from that review.

## Decision

**Detail pages (Project, Member)**
- The two cards in the top row are the same height. `.project-layout` used `align-items: start`, so each card was only as tall as its content; it now uses `stretch`.
- In the "Positions in the project" card the note *"positions are information only…"* overlapped the Project Senior row, because `.hint` has a negative top margin meant for hints under form fields. A rule for `.detail-list + .hint` gives it normal spacing there only; the other hints are unchanged.

**Forms**
- **Placeholders:** free-text fields show an example value, "เช่น …" / "Ex. …" (for example team name: *เช่น Solution*). The text lives in `messages.ts` under `ph.*` in Thai and English and is team wording that the BA can change. The project code example uses the format the system generates (`ABC-2026-0001`). No placeholder on date, date-time and number fields (the browser or a default value already shows the format), on passwords, or on the team rename field (it holds the current name). The invite email field used the word "อีเมล" as its placeholder and now shows an example like the rest.
- **Required fields:** a red `*` after the label of each field that the API or the form rejects when empty (`REQUIRED`, `…_REQUIRED`). It is `aria-hidden`, so screen readers read the label as before. Fields are not given the HTML `required` attribute, because the browser would then show its own messages, which changes how the forms behave. Fields labelled *(optional)*, the project owner in *Edit positions* (a project may have no owner, REQ-004), the parent team, and the estimate hours and minutes (they have defaults) have no mark.

| Screen | Marked fields |
| --- | --- |
| Sign up | name, email, password, phone |
| Log in | email, password |
| Create organisation | name, code, package |
| Organisation settings | code |
| Create team | team name, head |
| Create project | name, start date, Project Owner |
| Edit project details | name, code, start date |
| New Task | project, title, details, assignees |
| Task steps | title and details (resend, edit), reason (reject), assignee (reassign), transfer to, Solution, Note |
| Member details | hours per day |

**Buttons**
- Todo: *New Task* sits at the right of the page heading (`push-right`), like other pages.
- Project details: *New Task* moves from the page heading into the header of the *Workload in the project* card. It still shows only when the project accepts Tasks. Because it is inside that card it appears once the card has loaded; if the card fails to load, the button is not shown until *Try again*. Tasks can still be opened from Todo.

**Links**
- No underline, at rest or on hover. At rest links are `indigo-600` and weight 500; on hover they turn `indigo-900` and look heavier. The heavier look is a `text-shadow` in the text colour, not a bolder weight, so the text keeps its width and table columns do not move.
- New tokens: `--indigo-900`, and the aliases `--color-link` and `--color-link-hover`. Contrast on white: about 6.3:1 at rest, higher on hover.
- The sidebar menu and the logo keep their own hover and do not get the shadow. Member names on the Members page use the same hover as links.

**Breadcrumbs**
- The *← back* links on the detail pages are replaced by a breadcrumb: the parent menu as a link, `/`, then the current page.

| Page | Breadcrumb |
| --- | --- |
| Member details | **สมาชิก** / ข้อมูลสมาชิก |
| Project details | **โปรเจกต์** / รายละเอียดโปรเจกต์ |
| Task details | **Todo** / รายละเอียด Task, or **Follow up** / รายละเอียด Task when opened from Follow up |

- The parent label is the sidebar label of that menu. It is a `<nav>` with an `aria-label`, and the current page has `aria-current="page"`.
- Links from the Follow up list add `?from=follow-up` to the Task URL, so the breadcrumb leads back to Follow up, also after a reload. From anywhere else (Todo, notifications, after creating a Task) it leads to Todo, as the back link did.
- The four old back-link strings are removed from `messages.ts`; `crumb.*` strings are added.

**Sidebar motion**
- 0002 turned the sidebar animation off when the system asks for reduced motion (`prefers-reduced-motion: reduce`), so the sidebar snapped open and closed. On the product owner's machine that setting is on, and the open and close was hard to follow. With reduced motion the sidebar now animates its width in 120 ms and the menu labels in 80 ms, with no shadow transition. Without reduced motion nothing changes (240 ms and 160 ms).

## Options considered
- **Equal-height cards:** fixed heights or a minimum height. Rejected: content differs by role and language. `stretch` follows the taller card.
- **Placeholders:** a hint line under every field, or no examples. Rejected: a hint line per field makes long dialogs much taller. Placeholders vanish while typing, so they only carry examples; the rules that must stay visible (such as the organisation code format) keep their hint line.
- **Required marks:** the HTML `required` attribute, or "(required)" in words. Rejected: `required` brings browser pop-ups that differ from the app's own error messages, which is a behaviour change. Words make every label longer; the `*` is the common convention.
- **Link hover:** underline (the old style), or a colour change only. A colour change only was tried first, from `indigo-700` to `indigo-600`; the product owner found the two too alike. A bolder weight was rejected because table columns jump on hover.
- **Breadcrumb for Tasks:** always Todo, or the browser's history (`history.back()`). History was rejected: it fails when a Task is opened from a notification or a shared link, and a link cannot show where it goes. The query parameter is visible, survives a reload, and can be bookmarked.
- **Sidebar motion:** leave it off (respects the setting fully), or ignore the setting and use the full 240 ms. The short animation is a middle way: the change of width is visible, and the motion is half as long, with no shadow.

## Behaviour
No requirement, business rule or API changed, and no data is added to or removed from any screen. Points the BA should know about:
- The placeholder examples and the breadcrumb words are team wording in `messages.ts`.
- The red `*` follows the rules the system already enforces; it adds no new rule.
- **Not done in this change:** the product owner also asked to show the Task status instead of the Ticket status in the Todo and Follow up lists, and to remove the Task status under the title. That changes what users see: the approved REQ-005 design lists both statuses, the lists have one row per Ticket, and REQ-005 AC-23 is tested on the Ticket status there. It needs an OpenSpec change citing REQ-005 if the client still wants it. It was put on hold.

## Effect on tests
- Web build green (`ng build`). The bundle-size warning (871 kB against the 800 kB warning budget) was there before this change; the new strings add under 2 kB.
- Every `data-testid` is kept. The breadcrumb parent links keep the back links' ids (`member-back`, `projects-back`, `task-back`), so `backToMembers()` and the REQ-004 tests are unchanged. *New Task* keeps `task-new` and `project-new-task`.
- No test finds a field by placeholder or by label, so placeholders and `*` do not affect tests. The URL checks that end in `/tasks/<id>` follow Task creation or a notification, not the Follow up list, so `?from=follow-up` does not affect them.
- Each change was checked by hand in the running app (Chrome-based browser pane, 1024 px, Thai). The reduced-motion animation was checked through the computed style only; it was not watched at desktop width.
- **Not run:** the Playwright suite. It runs in full at the final verification before the next release.

## Not covered by this record
- `7953f3c` on the same branch adds a local dev account script (`npm run db:seed:dev`: `test@test.com`, admin of "Test Org") and `.claude/launch.json`. It is development tooling, not part of the app, and is described in its commit message.

## Follow-ups
- An OpenSpec change for the Todo and Follow up status column, if the client wants it (see Behaviour).
