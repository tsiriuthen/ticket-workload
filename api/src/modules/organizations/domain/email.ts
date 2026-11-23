/** Emails are compared lower-case and trimmed, the same way accounts stores them (REQ-001 I6). */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}
