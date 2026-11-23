# members Specification

## Purpose
Members of an organisation and how they join: admins and executives invite people by email (no email is sent; the invitee accepts or declines within 72 hours), every member is an employee with optional admin and executive roles, an organisation always keeps an active admin, members are made inactive rather than removed, and every member can see the member list. Team heads come from the OrgChart (REQ-003). Introduced by REQ-002.

## Requirements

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

### Requirement: Answering an invitation
A person SHALL see the pending, unexpired invitations for their email after signing up or logging in with that email, and SHALL be able to accept or decline each one. Accepting SHALL make them an active member with the invitation's roles; the organisation then appears on their choose-organisation screen. Declining SHALL remove the invitation without making them a member.

#### Scenario: New user signs up with the invited email and accepts
- **GIVEN** `somsri@example.com` has no account and has an invitation from A
- **WHEN** they sign up with that email
- **THEN** they see A's invitation
- **AND WHEN** they accept it
- **THEN** they are an employee of A and can choose A
- Source: REQ-002 AC-2

#### Scenario: Existing user sees the invitation after logging in
- **GIVEN** `somsri@example.com` has an account and an invitation from A
- **WHEN** they log in
- **THEN** they see A's invitation
- Source: REQ-002 AC-3

#### Scenario: Declined invitation gives no membership
- **GIVEN** a pending invitation
- **WHEN** the invitee declines it
- **THEN** it disappears for both the invitee and A, and the invitee is not a member of A
- Source: REQ-002 AC-4

### Requirement: Invitation expiry
An invitation SHALL expire 72 hours after it was created. An expired invitation SHALL NOT be accepted.

#### Scenario: Invitation expires at 72 hours
- **GIVEN** an invitation created 71 hours ago
- **WHEN** the invitee accepts it
- **THEN** they become a member
- **AND GIVEN** an invitation created 72 hours ago
- **WHEN** the invitee tries to accept it
- **THEN** it is refused as expired
- Source: REQ-002 AC-5

### Requirement: Cancelling an invitation
An active admin or executive SHALL be able to cancel a pending invitation. A cancelled invitation SHALL no longer be shown to the invitee.

#### Scenario: Admin or executive cancels a pending invitation
- **GIVEN** a pending invitation
- **WHEN** an admin or an executive cancels it
- **THEN** the invitee no longer sees it
- Source: REQ-002 AC-6

### Requirement: Repeated invitations
Inviting an email that belongs to an active member SHALL be refused with a message that the person is already a member. Inviting an email that belongs to an inactive member SHALL be refused with a message to make that member active instead. Inviting an email that already has a pending invitation SHALL cancel the old invitation and create a new one with the new roles and a new 72 hours.

#### Scenario: Inviting an active member is refused
- **GIVEN** `somsri@example.com` is an active member of A
- **WHEN** an admin invites that email
- **THEN** the request is refused with a message that the person is already a member
- Source: REQ-002 AC-8

#### Scenario: Inviting an inactive member is refused with a hint to reactivate
- **GIVEN** `somsri@example.com` is an inactive member of A
- **WHEN** an admin invites that email
- **THEN** the request is refused with a message to make the member active instead
- Source: REQ-002 AC-9

#### Scenario: Re-inviting replaces the pending invitation
- **GIVEN** a pending invitation for `somsri@example.com` as employee
- **WHEN** an admin invites that email again as employee and executive
- **THEN** the old invitation is gone, the new one has both roles, and its 72 hours start again
- Source: REQ-002 AC-10

### Requirement: Roles
Every member SHALL have the employee role, which cannot be removed. An active admin or executive SHALL be able to add or remove the admin and executive roles of any member, the admin role included. A member may hold several roles. A changed role SHALL take effect the next time that member chooses the organisation.

#### Scenario: Added role takes effect on the next organisation choice
- **GIVEN** a member who is an employee
- **WHEN** an admin adds the executive role
- **THEN** the member has both roles, and the executive's rights apply after they next choose the organisation
- Source: REQ-002 AC-11

#### Scenario: Executive can grant the admin role
- **GIVEN** an executive and another member
- **WHEN** the executive adds the admin role to that member
- **THEN** the member becomes an admin
- Source: REQ-002 AC-12

#### Scenario: The employee role cannot be removed
- **WHEN** anyone tries to remove a member's employee role
- **THEN** the request is refused and the member remains an employee
- Source: REQ-002 AC-15

### Requirement: Always an active admin
An organisation SHALL always have at least one active admin. Removing the admin role from, or making inactive, the last active admin SHALL be refused, whether or not inactive admins exist.

#### Scenario: The last active admin cannot lose the role or be made inactive
- **GIVEN** an organisation with one active admin (and possibly an inactive admin)
- **WHEN** someone removes that admin's admin role, or makes that admin inactive
- **THEN** the request is refused with a message that at least one admin is required
- Source: REQ-002 AC-13

#### Scenario: One of two active admins can lose the role
- **GIVEN** an organisation with two active admins
- **WHEN** the admin role is removed from one of them
- **THEN** the change is saved
- Source: REQ-002 AC-14

### Requirement: Inactive members
Members SHALL never be removed from an organisation. An active admin or executive SHALL be able to make a member inactive and make an inactive member active again. An inactive member SHALL stay in the member list with the status Inactive, SHALL NOT be able to do anything in the organisation, and their roles SHALL have no effect while inactive. When made active again, their previous roles SHALL apply after they next choose the organisation.

#### Scenario: Inactive member stays listed and can do nothing
- **GIVEN** a member who is an employee and an executive
- **WHEN** an admin makes them inactive
- **THEN** they are listed as Inactive
- **AND WHEN** they choose the organisation
- **THEN** they cannot invite, change roles or do anything else in it
- Source: REQ-002 AC-16

#### Scenario: Reactivated member gets the previous roles back
- **GIVEN** an inactive member who was an executive
- **WHEN** an executive makes them active again
- **THEN** their status is Active and, after they next choose the organisation, they have the executive's rights again
- Source: REQ-002 AC-17

### Requirement: Member list
Every active member SHALL see the list of all members of the chosen organisation with each member's name, roles, email, phone and status.

#### Scenario: Every member sees name, roles, email, phone and status
- **GIVEN** an employee of A
- **WHEN** they open the members page
- **THEN** they see the name, roles, email, phone and status of every member of A
- Source: REQ-002 AC-18

### Requirement: Isolation of members and invitations
Members and invitations SHALL be visible only within their organisation, except that a person SHALL see the invitations addressed to their own email.

#### Scenario: Members and invitations of another organisation cannot be read
- **GIVEN** a member of organisation B
- **WHEN** they request the members or invitations of organisation A
- **THEN** the request is refused and nothing of A is returned
- Source: REQ-002 AC-19
