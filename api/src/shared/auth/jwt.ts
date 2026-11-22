import type { Request, Server } from '@hapi/hapi';
import Jwt from '@hapi/jwt';
import { DomainError } from '../errors.ts';

export const JWT_ISSUER = 'ticket-workload';
export const JWT_AUDIENCE = 'ticket-workload';

export type OrgRole = 'ORG_ADMIN';

/**
 * Claims of a token. After login a token names only the account. Choosing an organisation issues a new
 * token that also carries orgId and the role there (REQ-001 BR-10, design T5).
 */
export interface AccountClaims {
  sub: string;
  email: string;
  orgId?: string;
  role?: OrgRole;
}

export interface OrgClaims extends AccountClaims {
  orgId: string;
  role: OrgRole;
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
      if (typeof p.orgId === 'string' && typeof p.role === 'string') {
        credentials.orgId = p.orgId;
        credentials.role = p.role as OrgRole;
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
 * Work features need a chosen organisation (REQ-001 BR-10, AC-10, AC-11).
 * Responds 403 NO_ORGANIZATION_CHOSEN so the web app can send the user to the choose screen.
 */
export function requireOrg(request: Request): OrgClaims {
  const claims = claimsOf(request);
  if (!claims.orgId || !claims.role) {
    throw new DomainError('NO_ORGANIZATION_CHOSEN', 403);
  }
  return claims as OrgClaims;
}

export function requireOrgAdmin(request: Request): OrgClaims {
  const claims = requireOrg(request);
  if (claims.role !== 'ORG_ADMIN') {
    throw new DomainError('ORG_ADMIN_REQUIRED', 403);
  }
  return claims;
}
