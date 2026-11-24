import type { ServerRoute } from '@hapi/hapi';
import { Prisma } from '@prisma/client';
import Joi from 'joi';
import { claimsOf, requireActiveMember, requireManager, requireOrg } from '../../shared/auth/jwt.ts';
import { bindOrg, withOrg, withUser, type Tx } from '../../shared/db.ts';
import { DomainError } from '../../shared/errors.ts';
import { profilesOf, userIdByEmail } from '../accounts/contracts.ts';
import { publish } from '../../shared/events/event-bus.ts';
import { INVITATION_CREATED, MEMBER_INACTIVATED, MEMBER_ROLES_CHANGED, type InvitationCreatedV1, type MemberInactivatedV1, type MemberRolesChangedV1 } from './contracts.ts';
import { normaliseEmail } from './domain/email.ts';
import { canBeInactive } from './domain/org-chart.ts';
import { lockOrgTree, teamNodes } from './org-tree.ts';
import { decideInvite, invitationExpiry, isExpired, leavesNoActiveAdmin, legacyRole, removesEmployee, type MemberState } from './domain/members.ts';

// REQ-002: invitations, roles, inactive members and the member list.
// REQ-003 changes: heads invite into their team, inactive members leave their team, reactivated members report
// to the reactivator, and the list shows team and hours per day.

const EMAIL = Joi.string().trim().max(254).email({ tlds: { allow: false } }).required();

function invitationView(i: { id: string; email: string; withAdmin: boolean; withExecutive: boolean; teamId: string | null; createdAt: Date; expiresAt: Date }) {
  return { id: i.id, email: i.email, roles: { admin: i.withAdmin, executive: i.withExecutive }, teamId: i.teamId, createdAt: i.createdAt, expiresAt: i.expiresAt };
}

/** The organisation's admin memberships, locked so two changes cannot both remove "the other" admin (design T5). */
async function lockAdmins(tx: Tx, organizationId: string) {
  return tx.$queryRaw<{ userId: string; status: 'ACTIVE' | 'INACTIVE' }[]>`
    SELECT "userId", "status"::text AS "status" FROM "Membership"
    WHERE "organizationId" = ${organizationId} AND "isAdmin" = true
    FOR UPDATE`;
}

async function dbNow(tx: Tx): Promise<Date> {
  const [row] = await tx.$queryRaw<{ now: Date }[]>`SELECT now() AS "now"`;
  return row!.now;
}

/** Apply a role or status change to one member, keeping at least one active admin (BR-4, BR-5, BR-16, BR-18). */
async function changeMember(tx: Tx, organizationId: string, actorId: string, userId: string, next: (m: MemberState) => MemberState) {
  await lockOrgTree(tx, organizationId); // REQ-003: a status change moves the member out of the tree
  const admins = await lockAdmins(tx, organizationId);
  const member = await tx.membership.findUnique({ where: { userId_organizationId: { userId, organizationId } } });
  if (!member) throw new DomainError('MEMBER_NOT_FOUND', 404);
  const before: MemberState = { isAdmin: member.isAdmin, isExecutive: member.isExecutive, status: member.status };
  const after = next(before);
  if (leavesNoActiveAdmin(admins, userId, after)) throw new DomainError('LAST_ACTIVE_ADMIN', 409);
  const statusChanged = after.status !== before.status;
  // REQ-003 BR-9: a head stays until replaced. BR-14: inactive leaves the team; reactivated has no team and
  // reports to the reactivator.
  if (statusChanged && after.status === 'INACTIVE' && !canBeInactive(userId, await teamNodes(tx, organizationId))) {
    throw new DomainError('HEAD_MUST_BE_REPLACED', 409);
  }
  const placement = !statusChanged ? {} : after.status === 'INACTIVE' ? { teamId: null } : { teamId: null, reportsToUserId: actorId };
  const updated = await tx.membership.update({
    where: { userId_organizationId: { userId, organizationId } },
    data: {
      isAdmin: after.isAdmin,
      isExecutive: after.isExecutive,
      role: legacyRole(after.isAdmin),
      status: after.status,
      ...(statusChanged ? { statusChangedAt: new Date() } : {}),
      ...placement,
    },
  });
  if (after.isAdmin !== before.isAdmin || after.isExecutive !== before.isExecutive) {
    // REQ-008 BR-6: tell the member their roles changed
    const payload: MemberRolesChangedV1 = { organizationId, userId, roles: { admin: after.isAdmin, executive: after.isExecutive }, actorUserId: actorId, at: new Date().toISOString() };
    await publish(tx, { organizationId, type: MEMBER_ROLES_CHANGED, aggregateId: userId, payload });
  }
  if (statusChanged && after.status === 'INACTIVE') {
    // REQ-004 BR-13: projects removes the member from every project position.
    const payload: MemberInactivatedV1 = { organizationId, userId, actorUserId: actorId, at: new Date().toISOString() };
    await publish(tx, { organizationId, type: MEMBER_INACTIVATED, aggregateId: userId, payload });
  }
  return { userId, roles: { admin: updated.isAdmin, executive: updated.isExecutive }, status: updated.status };
}

export const memberRoutes: ServerRoute[] = [
  // ───────────── organisation side ─────────────
  {
    method: 'GET',
    path: '/members',
    options: { description: 'Every member with name, roles, email, phone and status (REQ-002 BR-19, AC-18)' },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const rows = await withOrg(claims.sub, claims.orgId, (tx) =>
        tx.membership.findMany({ where: { organizationId: claims.orgId }, orderBy: { createdAt: 'asc' } }),
      );
      const profiles = await profilesOf(rows.map((r) => r.userId));
      return {
        members: rows.map((r) => {
          const p = profiles.get(r.userId);
          return {
            userId: r.userId,
            name: p?.name ?? '',
            email: p?.email ?? '',
            phone: p?.phone ?? '',
            roles: { employee: true, admin: r.isAdmin, executive: r.isExecutive },
            status: r.status,
            teamId: r.teamId,
            hoursPerDay: r.hoursPerDay,
          };
        }),
      };
    },
  },
  {
    method: 'PATCH',
    path: '/members/{userId}/roles',
    options: {
      description: 'Add or remove the admin and executive roles; employee cannot be removed (REQ-002 BR-1, BR-4, BR-5)',
      validate: {
        params: Joi.object({ userId: Joi.string().max(64).required() }),
        payload: Joi.object({ admin: Joi.boolean(), executive: Joi.boolean(), employee: Joi.boolean() }).min(1),
      },
    },
    handler: async (request) => {
      const claims = requireManager(request);
      const { userId } = request.params as { userId: string };
      const change = request.payload as { admin?: boolean; executive?: boolean; employee?: boolean };
      if (removesEmployee(change)) throw new DomainError('EMPLOYEE_ROLE_REQUIRED', 400);
      return withOrg(claims.sub, claims.orgId, (tx) =>
        changeMember(tx, claims.orgId, claims.sub, userId, (m) => ({
          ...m,
          isAdmin: change.admin ?? m.isAdmin,
          isExecutive: change.executive ?? m.isExecutive,
        })),
      );
    },
  },
  {
    method: 'POST',
    path: '/members/{userId}/inactivate',
    options: { description: 'Make a member inactive; never removed (REQ-002 BR-16, AC-16)', validate: { params: Joi.object({ userId: Joi.string().max(64).required() }) } },
    handler: async (request) => {
      const claims = requireManager(request);
      const { userId } = request.params as { userId: string };
      return withOrg(claims.sub, claims.orgId, (tx) => changeMember(tx, claims.orgId, claims.sub, userId, (m) => ({ ...m, status: 'INACTIVE' })));
    },
  },
  {
    method: 'POST',
    path: '/members/{userId}/activate',
    options: { description: 'Make an inactive member active again (REQ-002 BR-18, AC-17)', validate: { params: Joi.object({ userId: Joi.string().max(64).required() }) } },
    handler: async (request) => {
      const claims = requireManager(request);
      const { userId } = request.params as { userId: string };
      return withOrg(claims.sub, claims.orgId, (tx) => changeMember(tx, claims.orgId, claims.sub, userId, (m) => ({ ...m, status: 'ACTIVE' })));
    },
  },
  {
    method: 'GET',
    path: '/me/membership',
    options: { description: 'The caller own membership in the chosen organisation; the one thing an inactive member can read (S1)' },
    handler: async (request) => {
      const claims = requireOrg(request);
      const m = await withOrg(claims.sub, claims.orgId, (tx) =>
        tx.membership.findUnique({ where: { userId_organizationId: { userId: claims.sub, organizationId: claims.orgId } } }),
      );
      if (!m) throw new DomainError('MEMBER_NOT_FOUND', 404);
      return { organizationId: m.organizationId, roles: { employee: true, admin: m.isAdmin, executive: m.isExecutive }, status: m.status, statusChangedAt: m.statusChangedAt };
    },
  },
  {
    method: 'GET',
    path: '/invitations',
    options: { description: 'Pending invitations, for admins and executives (REQ-002 BR-15)' },
    handler: async (request) => {
      const claims = requireManager(request);
      const rows = await withOrg(claims.sub, claims.orgId, async (tx) => {
        const now = await dbNow(tx);
        return tx.invitation.findMany({ where: { organizationId: claims.orgId, status: 'PENDING', expiresAt: { gt: now } }, orderBy: { createdAt: 'desc' } });
      });
      return { invitations: rows.map(invitationView) };
    },
  },
  {
    method: 'POST',
    path: '/invitations',
    options: {
      description: 'Invite by email with optional admin and executive roles; a head invites into their team, employee only; no email is sent (REQ-002 BR-8, BR-12 to BR-14, REQ-003 BR-13)',
      validate: { payload: Joi.object({ email: EMAIL, admin: Joi.boolean().default(false), executive: Joi.boolean().default(false) }) },
    },
    handler: async (request, h) => {
      const claims = requireActiveMember(request);
      const body = request.payload as { email: string; admin: boolean; executive: boolean };
      const isManager = claims.roles.admin || claims.roles.executive;
      const email = normaliseEmail(body.email);
      const existingUserId = await userIdByEmail(email);

      const attempt = () =>
        withOrg(claims.sub, claims.orgId, async (tx) => {
          // REQ-003 BR-13: a head who is neither admin nor executive invites into their own team, employee only.
          let teamId: string | null = null;
          if (!isManager) {
            const headed = await tx.team.findFirst({ where: { organizationId: claims.orgId, headUserId: claims.sub } });
            if (!headed) throw new DomainError('MANAGER_REQUIRED', 403);
            if (body.admin || body.executive) throw new DomainError('HEAD_INVITES_EMPLOYEE_ONLY', 403);
            teamId = headed.id;
          }
          const member = existingUserId
            ? await tx.membership.findUnique({ where: { userId_organizationId: { userId: existingUserId, organizationId: claims.orgId } } })
            : null;
          const pending = await tx.invitation.findFirst({ where: { organizationId: claims.orgId, email, status: 'PENDING' } });
          const decision = decideInvite({
            member: member ? { isAdmin: member.isAdmin, isExecutive: member.isExecutive, status: member.status } : null,
            hasPendingInvitation: pending !== null,
          });
          if (decision === 'REFUSE_MEMBER') throw new DomainError('ALREADY_MEMBER', 409);
          if (decision === 'REFUSE_INACTIVE') throw new DomainError('MEMBER_INACTIVE_REACTIVATE', 409);
          const now = await dbNow(tx);
          if (decision === 'REPLACE_PENDING') {
            await tx.invitation.updateMany({ where: { organizationId: claims.orgId, email, status: 'PENDING' }, data: { status: 'REPLACED', answeredAt: now } });
          }
          const org = await tx.organization.findUniqueOrThrow({ where: { id: claims.orgId } });
          const created = await tx.invitation.create({
            data: {
              organizationId: claims.orgId,
              organizationName: org.name,
              email,
              withAdmin: body.admin,
              withExecutive: body.executive,
              teamId,
              invitedBy: claims.sub,
              createdAt: now,
              expiresAt: invitationExpiry(now),
            },
          });
          // REQ-008 BR-6: tell the invited account, if the email has one
          const payload: InvitationCreatedV1 = {
            organizationId: claims.orgId,
            organizationName: org.name,
            invitationId: created.id,
            invitedUserId: existingUserId,
            actorUserId: claims.sub,
            at: now.toISOString(),
          };
          await publish(tx, { organizationId: claims.orgId, type: INVITATION_CREATED, aggregateId: created.id, payload });
          return created;
        });

      try {
        return h.response({ invitation: invitationView(await attempt()) }).code(201);
      } catch (err) {
        // Two invitations for one email at the same time: the partial unique index lets one win; try once more,
        // which replaces it, so there is still one pending invitation (design, concurrency).
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          return h.response({ invitation: invitationView(await attempt()) }).code(201);
        }
        throw err;
      }
    },
  },
  {
    method: 'DELETE',
    path: '/invitations/{id}',
    options: { description: 'Cancel a pending invitation (REQ-002 BR-11, AC-6)', validate: { params: Joi.object({ id: Joi.string().max(64).required() }) } },
    handler: async (request) => {
      const claims = requireManager(request);
      const { id } = request.params as { id: string };
      const n = await withOrg(claims.sub, claims.orgId, (tx) =>
        tx.invitation.updateMany({ where: { id, organizationId: claims.orgId, status: 'PENDING' }, data: { status: 'CANCELLED', answeredAt: new Date() } }),
      );
      if (n.count === 0) throw new DomainError('INVITATION_NOT_PENDING', 409);
      return { cancelled: true };
    },
  },

  // ───────────── invitee side ─────────────
  {
    method: 'GET',
    path: '/me/invitations',
    options: { description: 'Pending, unexpired invitations sent to the caller email (REQ-002 BR-9, AC-2, AC-3)' },
    handler: async (request) => {
      const claims = claimsOf(request);
      const rows = await withUser(
        claims.sub,
        async (tx) => {
          const now = await dbNow(tx);
          return tx.invitation.findMany({ where: { email: claims.email, status: 'PENDING', expiresAt: { gt: now } }, orderBy: { createdAt: 'desc' } });
        },
        claims.email,
      );
      return { invitations: rows.map((i) => ({ ...invitationView(i), organizationId: i.organizationId, organizationName: i.organizationName })) };
    },
  },
  {
    method: 'POST',
    path: '/me/invitations/{id}/accept',
    options: { description: 'Accept an invitation and become an active member (REQ-002 BR-9, AC-2, AC-5)', validate: { params: Joi.object({ id: Joi.string().max(64).required() }) } },
    handler: async (request) => {
      const claims = claimsOf(request);
      const { id } = request.params as { id: string };
      try {
        return await withUser(
          claims.sub,
          async (tx) => {
            // RLS (invitation_own_email_read) shows only invitations sent to the caller's own email.
            const inv = await tx.invitation.findUnique({ where: { id } });
            if (!inv || inv.status !== 'PENDING') throw new DomainError('INVITATION_NOT_PENDING', 409);
            if (isExpired(inv.expiresAt, await dbNow(tx))) throw new DomainError('INVITATION_EXPIRED', 409);
            const answered = await tx.invitation.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'ACCEPTED', answeredAt: new Date() } });
            if (answered.count === 0) throw new DomainError('INVITATION_NOT_PENDING', 409);
            // Checked above that the invitation is pending, unexpired and addressed to the caller; only then bind
            // the transaction to its organisation so the new membership passes the policy's WITH CHECK.
            await bindOrg(tx, inv.organizationId);
            await lockOrgTree(tx, inv.organizationId); // REQ-003: the team cannot be deleted while we join it
            await tx.membership.create({
              data: {
                userId: claims.sub,
                organizationId: inv.organizationId,
                isAdmin: inv.withAdmin,
                isExecutive: inv.withExecutive,
                role: legacyRole(inv.withAdmin),
                teamId: inv.teamId, // REQ-003 BR-13: a head's invitation joins their team (null if it was deleted)
                reportsToUserId: inv.invitedBy, // REQ-003 BR-11: no team → reports to the inviter
              },
            });
            return { organizationId: inv.organizationId, organizationName: inv.organizationName, roles: { admin: inv.withAdmin, executive: inv.withExecutive } };
          },
          claims.email,
        );
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new DomainError('ALREADY_MEMBER', 409);
        }
        throw err;
      }
    },
  },
  {
    method: 'POST',
    path: '/me/invitations/{id}/decline',
    options: { description: 'Decline an invitation (REQ-002 BR-9, AC-4)', validate: { params: Joi.object({ id: Joi.string().max(64).required() }) } },
    handler: async (request) => {
      const claims = claimsOf(request);
      const { id } = request.params as { id: string };
      const n = await withUser(
        claims.sub,
        (tx) => tx.invitation.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'DECLINED', answeredAt: new Date() } }),
        claims.email,
      );
      if (n.count === 0) throw new DomainError('INVITATION_NOT_PENDING', 409);
      return { declined: true };
    },
  },
];
