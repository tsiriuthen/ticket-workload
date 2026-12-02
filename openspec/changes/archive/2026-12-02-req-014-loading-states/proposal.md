Source: REQ-014 ([requirement](../../../../requirements/REQ-014-loading-states/requirement.md), review status READY in round 3, signed 2026-11-29)

# Proposal: loading states (skeleton, failure and retry)

## Why
While data loads, each screen behaves differently today:
- Todo, Follow up and Dashboard show nothing at all until the data arrives
- Members shows a header over an empty table
- Projects can flash "ยังไม่มีโปรเจกต์" although projects exist

People cannot tell "loading" from "no data", and the page jumps when the data appears (REQ-014 section 1). A failed load also leaves the page empty, with no way to try again, because no page handles the error today. The team asked for a skeleton, and the client widened it to every part that loads data (R31-Q1, R32-Q1).

## What Changes
- **Loading states (new capability `loading-states`):** applies to every part that loads data, listed in REQ-014 BR-1 and BR-2. Each part has four states: loading, data, empty, failed.
  - **Loading:**
    - the part's real frame shows at once, for a table its real header row
    - skeleton blocks with no text or data fill the visible height of the part
    - no empty message shows
    - screen readers hear "กำลังโหลด" / "Loading"
    - no slow-load message ever appears
  - **Data:** the skeleton is replaced by the data in the same place.
  - **Empty:** the skeleton is replaced by the part's existing empty message.
  - **Failed:**
    - the skeleton is replaced by "โหลดข้อมูลไม่สำเร็จ" / "Could not load the data" and a "ลองใหม่" / "Try again" button
    - the button loads again, showing the skeleton first
  - **Reload after an action:** a part that reloads after a button in the page shows the skeleton again.
  - **Live updates:** live updates (new notifications in the bell) are added without a skeleton.
  - **Small screens:** phones and tablets behave the same as desktop.
- **Web only.** No API route, table or event changes. No change to who sees what data; the skeleton holds no organisation data.

## Capabilities

### New Capabilities
- `loading-states`: what every data-loading part of the web app shows while loading, after loading (data or empty), when loading fails, on reload after an action, and on live updates.

### Modified Capabilities
- None. `notifications` "Live updates" already says new notifications appear without reloading the page. This change only adds, in `loading-states`, that no skeleton shows when they arrive.

## Coverage of the requirement

### REQ-014 v3
| Item | Covered by (capability: requirement → scenario) |
| --- | --- |
| BR-1 tables in Todo, Follow up, Dashboard, Members, Projects (both tabs), project Tasks | loading-states: Parts that show loading states → AC-4 |
| BR-2 every other part that loads data | loading-states: Parts that show loading states → AC-10 |
| BR-3 real frame plus skeleton with no text | loading-states: Skeleton while loading → AC-1, AC-4 |
| BR-4 skeleton fills the visible height | loading-states: Skeleton while loading → AC-1, AC-10 |
| BR-5 at once, no delay | loading-states: Skeleton while loading → AC-1 |
| BR-6 no empty message while loading | loading-states: Skeleton while loading → AC-1, AC-5, AC-10 |
| BR-7 screen reader hears "กำลังโหลด" / "Loading" | loading-states: Loading is announced → AC-6 |
| BR-8 no slow-load message | loading-states: No message for a slow load → scenario `Source: REQ-014 BR-8` |
| BR-9 data replaces the skeleton | loading-states: Result after loading → AC-2 |
| BR-10 empty message replaces the skeleton | loading-states: Result after loading → AC-3 |
| BR-11 failure message and Try again | loading-states: Load failure and retry → AC-7 |
| BR-12 skeleton again on reload after an action | loading-states: Reload after an action → AC-8 |
| BR-13 live updates without a skeleton | loading-states: Live updates → AC-11 |
| BR-14 same on phones and tablets | loading-states: Small screens → AC-9 |
| AC-1 … AC-11 | one scenario each, marked `Source: REQ-014 AC-n` |

## Impact
- **api/:** none.
- **web/:**
  - a shared way to track a load as loading, data, empty or failed
  - a shared skeleton component that fills its area and is announced to screen readers
  - a shared failure block with Try again
  - every part in BR-1 and BR-2 moved onto these. Today the pages hold `null` until data arrives and have no error handling.
  - the bell keeps adding live notifications without a skeleton
  - new strings in `messages.ts` (Thai and English)
  - a new style file `loading.css`
- **e2e/:**
  - `req-014-loading-states.spec.ts` and a test plan `e2e/specs/req-014-loading-states.md`, written per AC and run at final verification (CLAUDE.md G4)
  - tests hold or fail API responses with `page.route`
  - existing tests are not weakened. Locators that read a table right after an action may need to wait for the reload, as they already do with Playwright's auto-waiting.

## Out of scope (from the requirement)
- Making data load faster; this requirement only changes what shows while waiting *(สรุปของทีม)*
- Paging or loading more while scrolling *(สรุปของทีม)*
- A message when loading takes long (R31-Q5)

Approved-by: Tarathep Siriuthen (SA, Tech lead) 2026-12-01
