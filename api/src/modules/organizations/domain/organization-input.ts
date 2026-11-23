/**
 * Organisation input (REQ-001 BR-12, BR-14).
 * - Name is required. Spaces at both ends are removed (SA decision S2); everything else is kept exactly,
 *   so "abc co" and "ABC Co" are different names and so are "ABC Co" and "ABC  Co".
 * - Description is optional (R7-Q2).
 * - A package must be chosen.
 * - REQ-001 v5 BR-21: the organisation code is required, 3 to 5 English letters, stored in capitals.
 */

export const MAX_NAME_LENGTH = 120;
export const MAX_DESCRIPTION_LENGTH = 1000;

export type OrgFieldProblem = 'REQUIRED' | 'TOO_LONG' | 'INVALID_ORG_CODE';

export interface ValidOrganization {
  name: string;
  code: string;
  description: string | null;
  packageCode: string;
}

export type OrgInputResult = { ok: true; value: ValidOrganization } | { ok: false; fields: Record<string, OrgFieldProblem> };

export function normaliseOrganizationName(name: string): string {
  return name.trim();
}

/** REQ-001 v5 BR-21: trimmed, in capitals, and only valid when it is 3 to 5 letters A–Z. */
export function normaliseOrganizationCode(code: unknown): { ok: true; code: string } | { ok: false; problem: OrgFieldProblem } {
  const text = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (!text) return { ok: false, problem: 'REQUIRED' };
  if (!/^[A-Z]{3,5}$/.test(text)) return { ok: false, problem: 'INVALID_ORG_CODE' };
  return { ok: true, code: text };
}

export function validateOrganization(input: { name?: unknown; code?: unknown; description?: unknown; packageCode?: unknown }): OrgInputResult {
  const fields: Record<string, OrgFieldProblem> = {};
  const name = typeof input.name === 'string' ? normaliseOrganizationName(input.name) : '';
  if (!name) fields.name = 'REQUIRED';
  else if (name.length > MAX_NAME_LENGTH) fields.name = 'TOO_LONG';

  const code = normaliseOrganizationCode(input.code);
  if (!code.ok) fields.code = code.problem;

  const rawDescription = typeof input.description === 'string' ? input.description.trim() : '';
  if (rawDescription.length > MAX_DESCRIPTION_LENGTH) fields.description = 'TOO_LONG';

  const packageCode = typeof input.packageCode === 'string' ? input.packageCode.trim() : '';
  if (!packageCode) fields.packageCode = 'REQUIRED';

  if (Object.keys(fields).length > 0) return { ok: false, fields };
  return { ok: true, value: { name, code: code.ok ? code.code : '', description: rawDescription || null, packageCode } };
}
