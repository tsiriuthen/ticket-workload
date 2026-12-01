# Spec Delta: loading-states

## Purpose

What every part of the web app that loads data shows while it loads, after it loads (data or empty), when loading fails, when it reloads after an action, and when live updates arrive (REQ-014).

## ADDED Requirements

### Requirement: Parts that show loading states
The loading states in this capability SHALL apply to every part of the web app that loads data. These are:
- **Tables:** Todo, Follow up, Dashboard, Members, Projects (both tabs: current and Archive) and the Task table in a project's detail
- **Pages:**
  - choose organisation
  - create organisation (the list of packages)
  - usage status
  - organisation settings
  - a member's page
  - OrgChart
  - project detail (details and history)
  - Task detail
  - the inactive member notice
- **Smaller parts:**
  - the notification list in the bell
  - the lists of people and projects in the new Task dialog
  - the overload warning when choosing assignees

A part added later that loads data SHALL follow the same rules.

#### Scenario: Each table shows its header and skeleton while loading
- **GIVEN** the data of a table in Todo, Follow up, Dashboard, Members, Projects (either tab) or a project's Task table has not finished loading
- **WHEN** the user opens that page
- **THEN** the table shows its real header row and skeleton rows, as in "The table frame and skeleton show at once"
- Source: REQ-014 AC-4

#### Scenario: Each other part shows a skeleton that fills it, with no empty message
- **GIVEN** the data of a page, the bell panel or the new Task dialog listed above has not finished loading
- **WHEN** the user opens that part
- **THEN** a skeleton fills the visible area of that part
- **AND** no empty message shows
- Source: REQ-014 AC-10

### Requirement: Skeleton while loading
While a part waits for its data, it SHALL show its real frame at once, with no delay. For a table, the frame is its real header row. With the frame it SHALL show skeleton blocks that contain no text and no data. The skeleton SHALL fill the visible height of the part:
- for a table, skeleton rows down to the bottom of the visible area
- for a smaller part, its whole area, such as the whole bell panel

While loading, the part SHALL NOT show its empty message.

#### Scenario: The table frame and skeleton show at once
- **GIVEN** the data of Todo has not finished loading
- **WHEN** the user opens Todo
- **THEN** the table header and skeleton rows show at once, filling the visible area
- **AND** the message "ไม่มีงานที่รอคุณ" / "Nothing waits for you" does not show
- Source: REQ-014 AC-1

#### Scenario: Projects never flash the empty message while loading
- **GIVEN** the organisation has projects
- **WHEN** the user opens Projects while the data has not finished loading
- **THEN** "ยังไม่มีโปรเจกต์" / "No projects yet." does not show
- Source: REQ-014 AC-5

### Requirement: Loading is announced
While a part shows its skeleton, a screen reader SHALL announce "กำลังโหลด" when the user's language is Thai and "Loading" when it is English.

#### Scenario: Screen reader hears loading in the chosen language
- **GIVEN** a part is showing its skeleton
- **WHEN** a screen reader reads it
- **THEN** it reads "กำลังโหลด" in Thai and "Loading" in English
- Source: REQ-014 AC-6

### Requirement: No message for a slow load
However long a load takes, the part SHALL keep showing its skeleton and SHALL NOT show any extra message about the wait.

#### Scenario: A long load shows only the skeleton
- **GIVEN** the data of Todo takes a long time to arrive
- **WHEN** the user waits on Todo
- **THEN** only the header and skeleton show, with no message about the wait
- Source: REQ-014 BR-8

### Requirement: Result after loading
When the data arrives, the skeleton SHALL disappear.
- **With data:** the data SHALL show in the same place.
- **Without data:** the part's existing empty message SHALL show, unchanged.

#### Scenario: Data replaces the skeleton
- **GIVEN** Todo is showing its skeleton
- **WHEN** the data arrives with at least one Ticket
- **THEN** the skeleton disappears and the Tickets show in the table
- Source: REQ-014 AC-2

#### Scenario: The empty message replaces the skeleton
- **GIVEN** the user has no work in Todo
- **WHEN** the data finishes loading
- **THEN** the skeleton disappears and "ไม่มีงานที่รอคุณ" / "Nothing waits for you" shows
- Source: REQ-014 AC-3

### Requirement: Load failure and retry
When a part's data fails to load, the skeleton SHALL disappear. In its place SHALL show:
- the message "โหลดข้อมูลไม่สำเร็จ" in Thai or "Could not load the data" in English
- a button "ลองใหม่" in Thai or "Try again" in English

The button SHALL load the data again, showing the skeleton first and then the result.

#### Scenario: Failure, then Try again succeeds
- **GIVEN** loading the data of Todo fails
- **WHEN** the user opens Todo
- **THEN** "โหลดข้อมูลไม่สำเร็จ" and a "ลองใหม่" button show ("Could not load the data" and "Try again" in English)
- **AND WHEN** the user presses "ลองใหม่" and the load succeeds
- **THEN** the skeleton shows first, then the data
- Source: REQ-014 AC-7

### Requirement: Reload after an action
When a part that already shows data loads it again, it SHALL show the skeleton again until the new data arrives. An example is a reload after the user presses a button in the page.

#### Scenario: Members reloads after a role change
- **GIVEN** the Members table shows data
- **WHEN** an admin changes a member's role and the table reloads
- **THEN** the skeleton shows while it reloads, then the updated data
- Source: REQ-014 AC-8

### Requirement: Live updates
Data that arrives by itself without the user asking SHALL be added without a skeleton, and the items already shown SHALL stay. An example is a new notification in the bell.

#### Scenario: A live notification is added without a skeleton
- **GIVEN** the bell panel is open and shows notifications
- **WHEN** a new notification arrives live
- **THEN** it appears in the list at once with no skeleton
- **AND** the notifications already shown stay
- Source: REQ-014 AC-11

### Requirement: Small screens
On phones and tablets, the loading states SHALL behave the same as on a desktop.

#### Scenario: Todo on a phone shows the frame and skeleton
- **GIVEN** the user opens Todo on a phone-sized screen
- **WHEN** the data has not finished loading
- **THEN** the table header and skeleton rows show as in "The table frame and skeleton show at once"
- Source: REQ-014 AC-9
