## MODIFIED Requirements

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
