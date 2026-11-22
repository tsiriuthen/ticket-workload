# accounts Specification

## Purpose
Accounts let a person sign up once and log in to every organisation they belong to: one email, one password, a phone number validated for its country, and consent to the privacy policy. Passwords follow fixed rules shown live while typing; login failures show one message, and repeated wrong passwords lock the account for a short time. Introduced by REQ-001.

## Requirements

### Requirement: Account sign-up
The system SHALL let a visitor create an account with a name, an email, a password and a phone number, all required, after ticking a required checkbox that accepts the privacy policy and terms of use (sample text in this release). An email SHALL have at most one account. The phone number SHALL be entered as a country code chosen from a list (default +66) plus a number, and SHALL be accepted only if it is a valid number for that country. After sign-up the user is logged in.

#### Scenario: Visitor signs up and lands on the no-organisation screen
- **GIVEN** a visitor without an account
- **WHEN** they enter a name, an email, a password that passes every rule and a phone number, tick the consent checkbox and press sign up
- **THEN** the account is created, the user is logged in, and they see the screen for users without an organisation
- Source: REQ-001 AC-1

#### Scenario: Phone number is validated for the chosen country code
- **GIVEN** the country code +66 is selected
- **WHEN** the visitor enters a number that is too short or too long for a Thai number and presses sign up
- **THEN** no account is created and the form says the phone number is invalid
- **AND WHEN** another country code is selected with a number valid for that country
- **THEN** the number is accepted
- Source: REQ-001 AC-4

#### Scenario: Sign-up without a required field or policy consent is rejected
- **WHEN** the visitor leaves one required field empty, or does not tick the consent checkbox, and presses sign up
- **THEN** no account is created and the form says what is missing
- Source: REQ-001 AC-5

#### Scenario: Sign-up with an existing email is rejected
- **GIVEN** an account already exists for an email
- **WHEN** a visitor signs up with the same email
- **THEN** no new account is created and the visitor is told to log in instead
- Source: REQ-001 AC-6

### Requirement: Password rules
A password SHALL have at least 8 characters, at least one uppercase letter, one lowercase letter, one digit and one symbol. It SHALL contain only English letters, digits and the symbols on an English keyboard, with no letters from other languages and no spaces. While the user types, the sign-up form SHALL show each rule with a green tick when it passes and a red cross when it does not, updated on every keystroke.

#### Scenario: Password checklist updates on every keystroke
- **GIVEN** the sign-up form
- **WHEN** the visitor types `abcdefg`
- **THEN** "lowercase letter" shows a green tick, and "at least 8 characters", "uppercase letter", "digit" and "symbol" show a red cross
- **AND** the ticks and crosses change after every keystroke
- Source: REQ-001 AC-2

#### Scenario: Password with a non-English letter or a space is rejected
- **WHEN** the visitor signs up with the password `Abcd123!ก` or `Abcd 123!`
- **THEN** no account is created and the form says the password contains characters that are not allowed
- Source: REQ-001 AC-3

### Requirement: Login
The system SHALL log a user in with email and password. When the email or the password is wrong, it SHALL show the same message in both cases: "ไม่สำเร็จ อีเมลหรือรหัสผ่านไม่ถูกต้อง" (English version translated by the team).

#### Scenario: Wrong email or password shows one generic message
- **GIVEN** an existing account
- **WHEN** the user logs in with a wrong email, or with the right email and a wrong password
- **THEN** both attempts show "ไม่สำเร็จ อีเมลหรือรหัสผ่านไม่ถูกต้อง" and nothing tells which part was wrong
- Source: REQ-001 AC-7

### Requirement: Login lockout
After 5 wrong passwords in a row for one account, the system SHALL lock that account for 5 minutes, during which even the right password is refused. A successful login SHALL reset the count.

#### Scenario: Fifth consecutive wrong password locks the account for 5 minutes
- **GIVEN** 4 wrong passwords in a row for an account
- **WHEN** a 5th wrong password is entered
- **THEN** the account is locked, the right password is refused for 5 minutes, and accepted again after 5 minutes
- Source: REQ-001 AC-8

#### Scenario: Successful login resets the failed-attempt counter
- **GIVEN** 4 wrong passwords followed by a successful login
- **WHEN** the user logs out and enters 4 more wrong passwords
- **THEN** the account is not locked
- Source: REQ-001 AC-9

### Requirement: Screens in Thai and English
The sign-up, login, choose-organisation and create-organisation screens SHALL be available in Thai and English, including the password rules and error messages, and the user SHALL be able to switch between them. Text the user enters is stored as typed and never translated.

#### Scenario: Sign-up, login and organisation screens switch between Thai and English
- **GIVEN** the user selects English
- **WHEN** they open the sign-up, login, choose-organisation and create-organisation screens
- **THEN** all screen text, the password rules and the error messages are in English
- **AND** switching back shows them in Thai
- Source: REQ-001 AC-18
