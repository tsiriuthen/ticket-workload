/**
 * Password rules (REQ-001 BR-4, BR-5). The web checklist shows the five checks in this order and
 * mirrors this file (web/src/app/core/password-rules.ts); keep the two in step.
 *
 * Allowed characters are English letters, digits and the symbols on an English keyboard, with no
 * letters from other languages and no space (R6-Q12, R7-Q8). In code: printable ASCII U+0021..U+007E
 * (design T4).
 */

export const MIN_PASSWORD_LENGTH = 8;

export type PasswordCheck = 'minLength' | 'uppercase' | 'lowercase' | 'digit' | 'symbol';

export const PASSWORD_CHECKS: readonly PasswordCheck[] = ['minLength', 'uppercase', 'lowercase', 'digit', 'symbol'];

export interface PasswordResult {
  checks: Record<PasswordCheck, boolean>;
  /** True when the password contains a character outside U+0021..U+007E, such as Thai letters or a space. */
  hasInvalidCharacters: boolean;
  valid: boolean;
}

const SYMBOL = /[!-/:-@[-`{-~]/;

export function checkPassword(password: string): PasswordResult {
  const checks: Record<PasswordCheck, boolean> = {
    minLength: [...password].length >= MIN_PASSWORD_LENGTH,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    digit: /[0-9]/.test(password),
    symbol: SYMBOL.test(password),
  };
  const hasInvalidCharacters = /[^\x21-\x7E]/.test(password);
  const valid = !hasInvalidCharacters && PASSWORD_CHECKS.every((c) => checks[c]);
  return { checks, hasInvalidCharacters, valid };
}
