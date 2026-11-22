import { checkPassword, type PasswordCheck } from './password-rules.ts';
import { normalisePhone } from './phone.ts';

/**
 * Sign-up validation (REQ-001 BR-2 to BR-6, AC-1 to AC-5). Returns every problem at once, keyed by
 * field, so the form can say what is missing (AC-5).
 */

export interface SignUpInput {
  name?: unknown;
  email?: unknown;
  password?: unknown;
  phoneCountry?: unknown;
  phoneNumber?: unknown;
  acceptedPolicy?: unknown;
}

export type FieldProblem =
  | 'REQUIRED'
  | 'TOO_LONG'
  | 'INVALID_EMAIL'
  | 'INVALID_PHONE'
  | 'PASSWORD_RULES'
  | 'PASSWORD_INVALID_CHARACTERS'
  | 'POLICY_NOT_ACCEPTED';

export interface ValidSignUp {
  name: string;
  email: string;
  password: string;
  phone: string;
}

export type SignUpResult =
  | { ok: true; value: ValidSignUp }
  | { ok: false; fields: Record<string, FieldProblem>; failedPasswordChecks: PasswordCheck[] };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** Emails are compared lower-case and trimmed, so "A@x.co" and "a@x.co" are one account (team convention). */
export function normaliseEmail(email: unknown): string {
  return text(email).toLowerCase();
}

export function validateSignUp(input: SignUpInput): SignUpResult {
  const fields: Record<string, FieldProblem> = {};
  let failedPasswordChecks: PasswordCheck[] = [];

  const name = text(input.name);
  if (!name) fields.name = 'REQUIRED';
  else if (name.length > 120) fields.name = 'TOO_LONG';

  const email = normaliseEmail(input.email);
  if (!email) fields.email = 'REQUIRED';
  else if (email.length > 254 || !EMAIL.test(email)) fields.email = 'INVALID_EMAIL';

  const password = typeof input.password === 'string' ? input.password : '';
  if (!password) {
    fields.password = 'REQUIRED';
  } else {
    const result = checkPassword(password);
    if (result.hasInvalidCharacters) fields.password = 'PASSWORD_INVALID_CHARACTERS';
    else if (!result.valid) fields.password = 'PASSWORD_RULES';
    failedPasswordChecks = (Object.keys(result.checks) as PasswordCheck[]).filter((c) => !result.checks[c]);
    if (password.length > 128) fields.password = 'TOO_LONG';
  }

  const phoneNumber = text(input.phoneNumber);
  const phoneCountry = text(input.phoneCountry);
  let phone: string | null = null;
  if (!phoneNumber || !phoneCountry) fields.phoneNumber = 'REQUIRED';
  else {
    phone = normalisePhone(phoneCountry, phoneNumber);
    if (!phone) fields.phoneNumber = 'INVALID_PHONE';
  }

  if (input.acceptedPolicy !== true) fields.acceptedPolicy = 'POLICY_NOT_ACCEPTED';

  if (Object.keys(fields).length > 0 || !phone) {
    return { ok: false, fields, failedPasswordChecks };
  }
  return { ok: true, value: { name, email, password, phone } };
}
