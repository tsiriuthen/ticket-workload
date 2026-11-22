/**
 * Organisation input (REQ-001 BR-12, BR-14).
 * - Name is required. Spaces at both ends are removed (SA decision S2); everything else is kept exactly,
 *   so "abc co" and "ABC Co" are different names and so are "ABC Co" and "ABC  Co".
 * - Description is optional (R7-Q2).
 * - A package must be chosen.
 */

export const MAX_NAME_LENGTH = 120;
export const MAX_DESCRIPTION_LENGTH = 1000;

export type OrgFieldProblem = 'REQUIRED' | 'TOO_LONG';

export interface ValidOrganization {
  name: string;
  description: string | null;
  packageCode: string;
}

export type OrgInputResult = { ok: true; value: ValidOrganization } | { ok: false; fields: Record<string, OrgFieldProblem> };

export function normaliseOrganizationName(name: string): string {
  return name.trim();
}

export function validateOrganization(input: { name?: unknown; description?: unknown; packageCode?: unknown }): OrgInputResult {
  const fields: Record<string, OrgFieldProblem> = {};
  const name = typeof input.name === 'string' ? normaliseOrganizationName(input.name) : '';
  if (!name) fields.name = 'REQUIRED';
  else if (name.length > MAX_NAME_LENGTH) fields.name = 'TOO_LONG';

  const rawDescription = typeof input.description === 'string' ? input.description.trim() : '';
  if (rawDescription.length > MAX_DESCRIPTION_LENGTH) fields.description = 'TOO_LONG';

  const packageCode = typeof input.packageCode === 'string' ? input.packageCode.trim() : '';
  if (!packageCode) fields.packageCode = 'REQUIRED';

  if (Object.keys(fields).length > 0) return { ok: false, fields };
  return { ok: true, value: { name, description: rawDescription || null, packageCode } };
}
