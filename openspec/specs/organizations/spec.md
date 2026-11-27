# organizations Specification

## Purpose
Organisations are the tenants of the service. A user creates one (becoming its first admin) or waits for an invitation, must choose an organisation before any work feature, and can switch between their organisations without logging in again. Each organisation has a code of 3 to 5 letters, the pair of name and code is unique across the service, and each organisation sees only its own data. Introduced by REQ-001; the organisation code by REQ-001 v5 with REQ-004.

## Requirements

### Requirement: Choosing an organisation
After login, a user who belongs to one or more organisations SHALL choose one before any work feature is available, and SHALL be able to switch to another of their organisations without logging in again. One account SHALL be used for every organisation the user belongs to.

#### Scenario: User in two organisations must choose one and can switch
- **GIVEN** a user who belongs to organisations A and B
- **WHEN** they log in
- **THEN** they must choose an organisation and cannot open work pages before choosing
- **AND WHEN** they choose A
- **THEN** they see only A's data, and can switch to B without logging in again
- Source: REQ-001 AC-10

### Requirement: Users without an organisation
A logged-in user who belongs to no organisation SHALL see a way to create an organisation and a note that they can wait for an invitation, and SHALL NOT reach any work feature. They SHALL also see their pending invitations, which they can accept or decline.

#### Scenario: User without an organisation sees create or wait-for-invite
- **GIVEN** a user who belongs to no organisation
- **WHEN** they log in
- **THEN** they see a create-organisation button and a note that they can wait for an invitation, and cannot open work pages
- Source: REQ-001 AC-11

#### Scenario: User without an organisation sees their pending invitations
- **GIVEN** a user who belongs to no organisation and has a pending invitation from A
- **WHEN** they log in
- **THEN** the same screen lists A's invitation with accept and decline
- Source: REQ-002 AC-2, AC-3

### Requirement: Creating an organisation
A logged-in user SHALL be able to create an organisation by entering a name (required), an organisation code (required), a description (optional) and choosing a package (required). The creator SHALL become the organisation's first admin.

#### Scenario: First organisation starts a 90-day trial with the chosen package from day 91
- **GIVEN** a user who has never used a trial
- **WHEN** they create an organisation with a name, an organisation code, no description and a chosen package
- **THEN** the organisation is created in trial for 90 days, the user is its admin, and the chosen package is recorded to take effect on day 91
- Source: REQ-001 AC-12

### Requirement: Organisation names
The pair of organisation name and organisation code SHALL be unique across the service: two organisations MAY share a name if their codes differ, and MAY share a code if their names differ. Spaces at the start and end of a name SHALL be removed before it is saved or compared. Inside the name, names are compared exactly as typed: names that differ only in letter case or in the spacing between words are different names.

#### Scenario: Exact duplicate organisation name is rejected; case or spacing difference is allowed
- **GIVEN** an organisation named "ABC Co" with the code ABC exists
- **WHEN** a user creates an organisation named "ABC Co" with the code ABC
- **THEN** it is not created and the user is told this name and code are already taken
- **AND WHEN** a user creates "ABC Co" with the code ABCD, "XYZ Co" with the code ABC, or "abc co" with the code ABC
- **THEN** each is created
- Source: REQ-001 AC-14

#### Scenario: Spaces at the start and end of a name are ignored
- **GIVEN** an organisation named "ABC Co" with the code ABC exists
- **WHEN** a user creates an organisation named " ABC Co " (with a space at each end) with the code ABC
- **THEN** it is not created and the user is told this name and code are already taken
- **AND WHEN** a user creates " New Co "
- **THEN** it is saved as "New Co"
- Source: REQ-001 BR-14; SA decision S2 at the REQ-001 G2 review 2026-11-23

### Requirement: Data isolation
A user SHALL see and change only data of the organisation they have chosen. A request for another organisation's data SHALL be refused, including when the user belongs to that other organisation but has not chosen it.

#### Scenario: Data of another organisation cannot be read
- **GIVEN** organisations A and B, and a user who belongs only to A
- **WHEN** the user requests B's data directly
- **THEN** the request is refused and nothing from B is returned
- Source: REQ-001 AC-15

### Requirement: Organisation code
Every organisation SHALL have a code of 3 to 5 English letters (A–Z), with no digits or other characters, stored in capital letters. Admins of the organisation SHALL be able to change it later; the change SHALL NOT alter project codes generated before it. Organisations that existed before codes were introduced SHALL be given a code when the change is deployed.

#### Scenario: Organisation code: 3 to 5 English letters, stored in capitals
- **WHEN** a user creates an organisation with the code "ab1", "AB" or "ABCDEF"
- **THEN** it is not created and the user is told the code must be 3 to 5 English letters
- **AND WHEN** the code is "abc"
- **THEN** the organisation is created with the code ABC
- Source: REQ-001 AC-19; REQ-004 AC-15

#### Scenario: An admin changes the organisation code
- **GIVEN** an organisation with the code ABC
- **WHEN** an admin changes it to "xyz"
- **THEN** the code is XYZ
- **AND WHEN** a member who is not an admin tries to change it
- **THEN** it is refused
- Source: REQ-001 BR-21; REQ-004 BR-8a
