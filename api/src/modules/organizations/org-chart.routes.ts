import type { ServerRoute } from '@hapi/hapi';
import Joi from 'joi';
import { requireActiveMember, requireManager } from '../../shared/auth/jwt.ts';
import { withOrg, type Tx } from '../../shared/db.ts';
import { DomainError } from '../../shared/errors.ts';
import { profilesOf } from '../accounts/contracts.ts';
import { canDeleteTeam, canMoveMember, headOf, placeHead, validHours, wouldCreateCycle } from './domain/org-chart.ts';
import { lockOrgTree, teamNodes } from './org-tree.ts';

// REQ-003: teams, heads, who reports to whom, team membership and working hours per day.

const ID = Joi.string().max(64);
const TEAM_NAME = Joi.string().trim().min(1).max(100);

/** The member must be an active member of the chosen organisation. */
async function activeMember(tx: Tx, organizationId: string, userId: string) {
  const m = await tx.membership.findUnique({ where: { userId_organizationId: { userId, organizationId } } });
  if (!m) throw new DomainError('MEMBER_NOT_FOUND', 404);
  if (m.status !== 'ACTIVE') throw new DomainError('MEMBER_INACTIVE', 409);
  return m;
}

async function teamOf(tx: Tx, organizationId: string, teamId: string) {
  const team = await tx.team.findFirst({ where: { id: teamId, organizationId } });
  if (!team) throw new DomainError('TEAM_NOT_FOUND', 404);
  return team;
}

/** Make `userId` head of `teamId` and put them in the parent team (BR-5, BR-6). The previous head stays where they are. */
async function setHead(tx: Tx, organizationId: string, teamId: string, userId: string) {
  await activeMember(tx, organizationId, userId);
  const teams = await teamNodes(tx, organizationId);
  const team = teams.find((t) => t.id === teamId)!;
  const placed = placeHead(userId, team, teams);
  if (!placed.ok) throw new DomainError('ALREADY_HEADS_A_TEAM', 409);
  await tx.membership.update({ where: { userId_organizationId: { userId, organizationId } }, data: { teamId: placed.teamId } });
  await tx.team.update({ where: { id: teamId }, data: { headUserId: userId } });
}

function teamView(t: { id: string; name: string; parentId: string | null; headUserId: string }) {
  return { id: t.id, name: t.name, parentId: t.parentId, headUserId: t.headUserId };
}

export const orgChartRoutes: ServerRoute[] = [
  {
    method: 'GET',
    path: '/org-chart',
    options: { description: 'The whole chart for every active member: teams, heads, members and their heads (REQ-003 BR-16, AC-14)' },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { teams, members } = await withOrg(claims.sub, claims.orgId, async (tx) => ({
        teams: await teamNodes(tx, claims.orgId),
        members: await tx.membership.findMany({ where: { organizationId: claims.orgId, status: 'ACTIVE' }, orderBy: { createdAt: 'asc' } }),
      }));
      const profiles = await profilesOf(members.map((m) => m.userId));
      return {
        teams: teams.map(teamView),
        executives: members.filter((m) => m.isExecutive).map((m) => m.userId),
        members: members.map((m) => ({
          userId: m.userId,
          name: profiles.get(m.userId)?.name ?? '',
          email: profiles.get(m.userId)?.email ?? '',
          roles: { employee: true, admin: m.isAdmin, executive: m.isExecutive },
          teamId: m.teamId,
          headsTeamId: teams.find((t) => t.headUserId === m.userId)?.id ?? null,
          head: headOf(m, teams),
          hoursPerDay: m.hoursPerDay,
        })),
      };
    },
  },
  {
    method: 'POST',
    path: '/teams',
    options: {
      description: 'Create a team, top level or under a parent, with its head (REQ-003 BR-1 to BR-3, AC-1, AC-2)',
      validate: { payload: Joi.object({ name: TEAM_NAME.required(), parentId: ID.allow(null).default(null), headUserId: ID.required() }) },
    },
    handler: async (request, h) => {
      const claims = requireManager(request);
      const body = request.payload as { name: string; parentId: string | null; headUserId: string };
      const team = await withOrg(claims.sub, claims.orgId, async (tx) => {
        await lockOrgTree(tx, claims.orgId);
        if (body.parentId) await teamOf(tx, claims.orgId, body.parentId);
        await activeMember(tx, claims.orgId, body.headUserId);
        const teams = await teamNodes(tx, claims.orgId);
        if (teams.some((t) => t.headUserId === body.headUserId)) throw new DomainError('ALREADY_HEADS_A_TEAM', 409);
        const created = await tx.team.create({
          data: { organizationId: claims.orgId, name: body.name, parentId: body.parentId, headUserId: body.headUserId },
        });
        await tx.membership.update({
          where: { userId_organizationId: { userId: body.headUserId, organizationId: claims.orgId } },
          data: { teamId: body.parentId },
        });
        return created;
      });
      return h.response({ team: teamView(team) }).code(201);
    },
  },
  {
    method: 'PATCH',
    path: '/teams/{id}',
    options: {
      description: 'Rename a team or move it under another parent; its head moves with it (REQ-003 BR-1, design S1)',
      validate: { params: Joi.object({ id: ID.required() }), payload: Joi.object({ name: TEAM_NAME, parentId: ID.allow(null) }).min(1) },
    },
    handler: async (request) => {
      const claims = requireManager(request);
      const { id } = request.params as { id: string };
      const body = request.payload as { name?: string; parentId?: string | null };
      const team = await withOrg(claims.sub, claims.orgId, async (tx) => {
        await lockOrgTree(tx, claims.orgId);
        const current = await teamOf(tx, claims.orgId, id);
        const moving = body.parentId !== undefined && body.parentId !== current.parentId;
        if (moving) {
          if (body.parentId) await teamOf(tx, claims.orgId, body.parentId);
          if (wouldCreateCycle(id, body.parentId ?? null, await teamNodes(tx, claims.orgId))) throw new DomainError('TEAM_CYCLE', 409);
          // S1: the head sits in the new parent team, or in no team when the team becomes top level.
          await tx.membership.update({
            where: { userId_organizationId: { userId: current.headUserId, organizationId: claims.orgId } },
            data: { teamId: body.parentId ?? null },
          });
        }
        return tx.team.update({
          where: { id },
          data: { ...(body.name !== undefined ? { name: body.name } : {}), ...(moving ? { parentId: body.parentId ?? null } : {}) },
        });
      });
      return { team: teamView(team) };
    },
  },
  {
    method: 'PUT',
    path: '/teams/{id}/head',
    options: {
      description: 'Set or change the head of a team (REQ-003 BR-5, BR-6, AC-4 to AC-6)',
      validate: { params: Joi.object({ id: ID.required() }), payload: Joi.object({ userId: ID.required() }) },
    },
    handler: async (request) => {
      const claims = requireManager(request);
      const { id } = request.params as { id: string };
      const { userId } = request.payload as { userId: string };
      return withOrg(claims.sub, claims.orgId, async (tx) => {
        await lockOrgTree(tx, claims.orgId);
        await teamOf(tx, claims.orgId, id);
        await setHead(tx, claims.orgId, id, userId);
        return { team: teamView(await teamOf(tx, claims.orgId, id)) };
      });
    },
  },
  {
    method: 'DELETE',
    path: '/teams/{id}',
    options: { description: 'Delete a team with no members and no sub-teams (REQ-003 BR-4, AC-3)', validate: { params: Joi.object({ id: ID.required() }) } },
    handler: async (request) => {
      const claims = requireManager(request);
      const { id } = request.params as { id: string };
      await withOrg(claims.sub, claims.orgId, async (tx) => {
        await lockOrgTree(tx, claims.orgId);
        await teamOf(tx, claims.orgId, id);
        const members = await tx.membership.count({ where: { organizationId: claims.orgId, teamId: id } });
        const children = await tx.team.count({ where: { organizationId: claims.orgId, parentId: id } });
        if (!canDeleteTeam(members, children)) throw new DomainError('TEAM_NOT_EMPTY', 409, { members, children });
        await tx.team.delete({ where: { id } });
      });
      return { deleted: true };
    },
  },
  {
    method: 'PUT',
    path: '/members/{userId}/team',
    options: {
      description: 'Move a member to a team or out of any team (REQ-003 BR-9, BR-10, BR-12, AC-8, AC-10)',
      validate: { params: Joi.object({ userId: ID.required() }), payload: Joi.object({ teamId: ID.allow(null).required() }) },
    },
    handler: async (request) => {
      const claims = requireManager(request);
      const { userId } = request.params as { userId: string };
      const { teamId } = request.payload as { teamId: string | null };
      return withOrg(claims.sub, claims.orgId, async (tx) => {
        await lockOrgTree(tx, claims.orgId);
        await activeMember(tx, claims.orgId, userId);
        if (teamId) await teamOf(tx, claims.orgId, teamId);
        if (!canMoveMember(userId, teamId, await teamNodes(tx, claims.orgId))) throw new DomainError('HEAD_MUST_BE_REPLACED', 409);
        const m = await tx.membership.update({ where: { userId_organizationId: { userId, organizationId: claims.orgId } }, data: { teamId } });
        return { userId, teamId: m.teamId };
      });
    },
  },
  {
    method: 'PUT',
    path: '/members/{userId}/hours',
    options: {
      description: 'Working hours per day, an integer from 1 to 24 (REQ-003 BR-15, AC-13)',
      validate: { params: Joi.object({ userId: ID.required() }), payload: Joi.object({ hoursPerDay: Joi.any().required() }) },
    },
    handler: async (request) => {
      const claims = requireManager(request);
      const { userId } = request.params as { userId: string };
      const { hoursPerDay } = request.payload as { hoursPerDay: unknown };
      if (!validHours(hoursPerDay)) throw new DomainError('INVALID_HOURS', 400);
      return withOrg(claims.sub, claims.orgId, async (tx) => {
        const n = await tx.membership.updateMany({ where: { userId, organizationId: claims.orgId }, data: { hoursPerDay } });
        if (n.count === 0) throw new DomainError('MEMBER_NOT_FOUND', 404);
        return { userId, hoursPerDay };
      });
    },
  },
];
