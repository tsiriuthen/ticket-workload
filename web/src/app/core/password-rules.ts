/**
 * Password rules for the live checklist (REQ-001 BR-4, BR-5, AC-2, AC-3).
 * Mirrors api/src/modules/accounts/domain/password-rules.ts; keep the two in step. The API is the
 * authority: it checks again on sign-up.
 *
 * Allowed characters: printable ASCII U+0021..U+007E, i.e. English letters, digits and the symbols on an
 * English keyboard, with no letters from other languages and no space (R6-Q12, R7-Q8, design T4).
 */

export const MIN_PASSWORD_LENGTH = 8;

export type PasswordCheck = 'minLength' | 'uppercase' | 'lowercase' | 'digit' | 'symbol';

/** Order shown in the checklist. */
export const PASSWORD_CHECKS: readonly PasswordCheck[] = ['minLength', 'uppercase', 'lowercase', 'digit', 'symbol'];

export interface PasswordResult {
  checks: Record<PasswordCheck, boolean>;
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
  return { checks, hasInvalidCharacters, valid: !hasInvalidCharacters && PASSWORD_CHECKS.every((c) => checks[c]) };
}
