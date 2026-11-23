import { randomUUID } from 'node:crypto';
import type { ServerRoute } from '@hapi/hapi';
import { Prisma } from '@prisma/client';
import Joi from 'joi';
import type { AppConfig } from '../../config.ts';
import { claimsOf, requireActiveMember, requireOrgAdmin, signToken, type MemberStatus, type OrgRoles } from '../../shared/auth/jwt.ts';
import { bindOrg, withOrg, withUser } from '../../shared/db.ts';
import { DomainError } from '../../shared/errors.ts';
import { publish } from '../../shared/events/event-bus.ts';
import { startSubscription } from '../subscriptions/contracts.ts';
import { ORGANIZATION_CREATED, type OrganizationCreatedV1 } from './contracts.ts';
import { normaliseOrganizationCode, validateOrganization } from './domain/organization-input.ts';

export interface MembershipView {
  organizationId: string;
  organizationName: string;
  roles: OrgRoles; // employee is implied: every member is one (REQ-002 BR-1)
  status: MemberStatus;
}

export function organizationRoutes(config: AppConfig): ServerRoute[] {
  const issue = (sub: string, email: string, m: MembershipView) =>
    signToken({ sub, email, orgId: m.organizationId, roles: m.roles, status: m.status }, config.jwtSecret, config.jwtTtlSeconds);

  /** The caller's own memberships in every organisation (RLS policy membership_own_rows). */
  const membershipsOf = (userId: string) =>
    withUser(userId, async (tx) => {
      const rows = await tx.membership.findMany({ where: { userId }, include: { organization: true }, orderBy: { createdAt: 'asc' } });
      return rows.map(
        (m): MembershipView => ({
          organizationId: m.organizationId,
          organizationName: m.organization.name,
          roles: { admin: m.isAdmin, executive: m.isExecutive },
          status: m.status,
        }),
      );
    });

  return [
    {
      method: 'GET',
      path: '/me/organizations',
      options: { description: 'Organisations the caller belongs to, for the choose screen (REQ-001 AC-10, AC-11)' },
      handler: async (request) => {
        const claims = claimsOf(request);
        return { organizations: await membershipsOf(claims.sub), chosenOrganizationId: claims.orgId ?? null };
      },
    },
    {
      method: 'POST',
      path: '/session/organization',
      options: {
        description: 'Choose or switch organisation without logging in again; the token carries the current roles and status (REQ-001 BR-10, REQ-002 BR-7)',
        validate: { payload: Joi.object({ organizationId: Joi.string().max(64).required() }) },
      },
      handler: async (request) => {
        const claims = claimsOf(request);
        const { organizationId } = request.payload as { organizationId: string };
        const chosen = (await membershipsOf(claims.sub)).find((m) => m.organizationId === organizationId);
        if (!chosen) throw new DomainError('NOT_A_MEMBER', 403);
        return { token: issue(claims.sub, claims.email, chosen), organization: chosen };
      },
    },
    {
      method: 'POST',
      path: '/organizations',
      options: {
        description: 'Create an organisation; the creator becomes its admin and a subscription starts (REQ-001 AC-12 to AC-14)',
        validate: { payload: Joi.object().unknown(true).required() },
      },
      handler: async (request, h) => {
        const claims = claimsOf(request);
        const input = validateOrganization(request.payload as Record<string, unknown>);
        if (!input.ok) throw new DomainError('VALIDATION_FAILED', 400, { fields: input.fields });
        const { name, code, description, packageCode } = input.value;
        const organizationId = randomUUID();
        const now = new Date();
        try {
          const result = await withUser(claims.sub, async (tx) => {
            await bindOrg(tx, organizationId);
            const org = await tx.organization.create({ data: { id: organizationId, name, code, description, createdBy: claims.sub, createdAt: now } });
            await tx.membership.create({ data: { userId: claims.sub, organizationId, role: 'ORG_ADMIN', isAdmin: true } });
            const subscription = await startSubscription(tx, { organizationId, userId: claims.sub, packageCode, now });
            const payload: OrganizationCreatedV1 = { organizationId, createdBy: claims.sub, createdAt: now.toISOString() };
            await publish(tx, { organizationId, type: ORGANIZATION_CREATED, aggregateId: organizationId, payload });
            return { org, subscription };
          });
          const membership: MembershipView = { organizationId, organizationName: result.org.name, roles: { admin: true, executive: false }, status: 'ACTIVE' };
          return h
            .response({
              token: issue(claims.sub, claims.email, membership),
              organization: { id: organizationId, name: result.org.name, code: result.org.code, description: result.org.description },
              subscription: {
                packageCode,
                trialGranted: result.subscription.trialGranted,
                trialEndsAt: result.subscription.trialEndsAt,
                packageEffectiveAt: result.subscription.packageEffectiveAt,
              },
            })
            .code(201);
        } catch (err) {
          // REQ-001 v5 AC-14: the unique index on (trimmed name, code) rejects an exact duplicate pair, also under a race.
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            throw new DomainError('ORGANIZATION_NAME_CODE_TAKEN', 409);
          }
          throw err;
        }
      },
    },
    {
      method: 'GET',
      path: '/organizations/{id}',
      options: {
        description: 'Details of the chosen organisation. Any other id is refused (REQ-001 BR-15, AC-15)',
        validate: { params: Joi.object({ id: Joi.string().max(64).required() }) },
      },
      handler: async (request) => {
        const claims = requireActiveMember(request);
        const { id } = request.params as { id: string };
        if (id !== claims.orgId) throw new DomainError('ORGANIZATION_ACCESS_DENIED', 403);
        const org = await withOrg(claims.sub, claims.orgId, (tx) => tx.organization.findUnique({ where: { id } }));
        if (!org) throw new DomainError('ORGANIZATION_ACCESS_DENIED', 403);
        return { id: org.id, name: org.name, code: org.code, description: org.description, createdAt: org.createdAt, roles: claims.roles };
      },
    },
    {
      method: 'PATCH',
      path: '/organization/code',
      options: {
        description: 'Change the organisation code; generated project codes already given stay (REQ-001 v5 BR-21, REQ-004 BR-8a)',
        validate: { payload: Joi.object({ code: Joi.any().required() }) },
      },
      handler: async (request) => {
        const claims = requireOrgAdmin(request);
        const parsed = normaliseOrganizationCode((request.payload as { code: unknown }).code);
        if (!parsed.ok) throw new DomainError('VALIDATION_FAILED', 400, { fields: { code: parsed.problem } });
        try {
          const org = await withOrg(claims.sub, claims.orgId, (tx) =>
            tx.organization.update({ where: { id: claims.orgId }, data: { code: parsed.code } }),
          );
          return { id: org.id, code: org.code };
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            throw new DomainError('ORGANIZATION_NAME_CODE_TAKEN', 409);
          }
          throw err;
        }
      },
    },
  ];
}
