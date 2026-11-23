## MODIFIED Requirements

### Requirement: Inviting members
An active member who is an admin or an executive SHALL be able to invite a person by email, with the employee role and, optionally, the admin and/or executive role. An active team head who is neither SHALL also be able to invite, only into their own team and only with the employee role, without anyone's approval. No email SHALL be sent. The invitation SHALL appear in the organisation's list of pending invitations, which admins and executives can see. A member who is none of these SHALL NOT be able to invite.

#### Scenario: Admin invites by email with the default employee role
- **GIVEN** an admin of organisation A
- **WHEN** they invite `somsri@example.com` without choosing extra roles
- **THEN** a pending invitation with the employee role appears in A's pending invitations, and no email is sent
- Source: REQ-002 AC-1

#### Scenario: Executive can invite; a plain employee cannot
- **GIVEN** organisation A with an executive and a member who is only an employee
- **WHEN** the executive invites an email
- **THEN** the invitation is created
- **AND WHEN** the employee tries to invite
- **THEN** the request is refused
- Source: REQ-002 AC-7

#### Scenario: A head invites into their own team with the employee role only
- **GIVEN** Somying heads "Sales North" and is neither admin nor executive
- **WHEN** she invites `somsak@example.com` and he accepts
- **THEN** he is an employee in "Sales North", with no approval needed
- **AND WHEN** she invites someone with the admin or executive role
- **THEN** the request is refused
- Source: REQ-003 AC-11
