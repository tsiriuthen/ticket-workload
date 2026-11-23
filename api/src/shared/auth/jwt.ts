import type { Request, Server } from '@hapi/hapi';
import Jwt from '@hapi/jwt';
import { DomainError } from '../errors.ts';

export const JWT_ISSUER = 'ticket-workload';
export const JWT_AUDIENCE = 'ticket-workload';

/** Extra roles beyond employee, which every member has (REQ-002 BR-1). */
export interface OrgRoles {
  admin: boolean;
  executive: boolean;
}

export type MemberStatus = 'ACTIVE' | 'INACTIVE';

/**
 * Claims of a token. After login a token names only the account. Choosing an organisation issues a new
 * token that also carries orgId, the member's roles and status there (REQ-001 BR-10, design T5).
 * Roles and status are read when the organisation is chosen, so a change takes effect on the next choice
 * (REQ-002 BR-7, design T3).
 */
export interface AccountClaims {
  sub: string;
  email: string;
  orgId?: string;
  roles?: OrgRoles;
  status?: MemberStatus;
}

export interface OrgClaims extends AccountClaims {
  orgId: string;
  roles: OrgRoles;
  status: MemberStatus;
}

export async function registerJwtAuth(server: Server, secret: string): Promise<void> {
  await server.register(Jwt);
  server.auth.strategy('jwt', 'jwt', {
    keys: { key: secret, algorithms: ['HS256'] },
    verify: { aud: JWT_AUDIENCE, iss: JWT_ISSUER, sub: false, nbf: true, exp: true, timeSkewSec: 15 },
    validate: (artifacts: { decoded: { payload: Record<string, unknown> } }) => {
      const p = artifacts.decoded.payload;
      if (typeof p.sub !== 'string') {
        return { isValid: false };
      }
      const credentials: AccountClaims = { sub: p.sub, email: String(p.email ?? '') };
      const roles = p.roles as Partial<OrgRoles> | undefined;
      if (typeof p.orgId === 'string' && roles && (p.status === 'ACTIVE' || p.status === 'INACTIVE')) {
        credentials.orgId = p.orgId;
        credentials.roles = { admin: roles.admin === true, executive: roles.executive === true };
        credentials.status = p.status;
      }
      return { isValid: true, credentials };
    },
  });
  server.auth.default('jwt');
}

export function signToken(claims: AccountClaims, secret: string, ttlSec: number): string {
  return Jwt.token.generate(
    { ...claims, aud: JWT_AUDIENCE, iss: JWT_ISSUER },
    { key: secret, algorithm: 'HS256' },
    { ttlSec },
  );
}

export function claimsOf(request: Request): AccountClaims {
  return request.auth.credentials as unknown as AccountClaims;
}

/**
 * A chosen organisation (REQ-001 BR-10, AC-10, AC-11), active or inactive.
 * Responds 403 NO_ORGANIZATION_CHOSEN so the web app can send the user to the choose screen.
 */
export function requireOrg(request: Request): OrgClaims {
  const claims = claimsOf(request);
  if (!claims.orgId || !claims.roles || !claims.status) {
    throw new DomainError('NO_ORGANIZATION_CHOSEN', 403);
  }
  return claims as OrgClaims;
}

/** Every organisation feature needs an active member: an inactive one can do nothing (REQ-002 BR-17). */
export function requireActiveMember(request: Request): OrgClaims {
  const claims = requireOrg(request);
  if (claims.status !== 'ACTIVE') {
    throw new DomainError('MEMBER_INACTIVE', 403);
  }
  return claims;
}

/** Invite, cancel, change roles, inactivate and reactivate: an active admin or executive (REQ-002 BR-6). */
export function requireManager(request: Request): OrgClaims {
  const claims = requireActiveMember(request);
  if (!claims.roles.admin && !claims.roles.executive) {
    throw new DomainError('MANAGER_REQUIRED', 403);
  }
  return claims;
}

export function requireOrgAdmin(request: Request): OrgClaims {
  const claims = requireActiveMember(request);
  if (!claims.roles.admin) {
    throw new DomainError('ORG_ADMIN_REQUIRED', 403);
  }
  return claims;
}
