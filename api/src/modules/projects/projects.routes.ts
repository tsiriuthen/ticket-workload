import type { ServerRoute } from '@hapi/hapi';
import { Prisma, type ProjectHistoryAction } from '@prisma/client';
import Joi from 'joi';
import { requireActiveMember } from '../../shared/auth/jwt.ts';
import { withOrg, type Tx } from '../../shared/db.ts';
import { DomainError } from '../../shared/errors.ts';
import { publish } from '../../shared/events/event-bus.ts';
import { profilesOf } from '../accounts/contracts.ts';
import { activeMemberIds, memberAccess, organizationCode } from '../organizations/contracts.ts';
import {
  canArchive,
  canCreateProject,
  generatedCode,
  isDate,
  MAX_DESCRIPTION_LENGTH,
  MAX_PROJECT_CODE_LENGTH,
  MAX_PROJECT_NAME_LENGTH,
  nextStatus,
  normaliseText,
  projectRights,
  startYear,
  type Rights,
  type StatusAction,
} from './domain/projects.ts';
import { PROJECT_POSITIONS_CHANGED, PROJECT_STATUS_CHANGED, type PositionChange, type ProjectPositionsChangedV1, type ProjectStatusChangedV1 } from './contracts.ts';

/** REQ-008 BR-6: tell people set as or removed from a position. */
async function positionsEvent(tx: Tx, p: { id: string; organizationId: string; code: string; name: string }, actorUserId: string, changes: PositionChange[]) {
  if (changes.length === 0) return;
  const payload: ProjectPositionsChangedV1 = { organizationId: p.organizationId, projectId: p.id, projectCode: p.code, projectName: p.name, changes, actorUserId, at: new Date().toISOString() };
  await publish(tx, { organizationId: p.organizationId, type: PROJECT_POSITIONS_CHANGED, aggregateId: p.id, payload });
}

function diff(before: string[], after: string[], position: PositionChange['position']): PositionChange[] {
  return [
    ...after.filter((u) => !before.includes(u)).map((userId) => ({ userId, position, change: 'ADDED' as const })),
    ...before.filter((u) => !after.includes(u)).map((userId) => ({ userId, position, change: 'REMOVED' as const })),
  ];
}

// REQ-004: projects, positions, statuses, archive and history. REQ-001 v5 supplies the organisation code.

const ID = Joi.string().max(64);
type FieldProblem = 'REQUIRED' | 'TOO_LONG' | 'INVALID_DATE';

const projectInclude = { positions: true } satisfies Prisma.ProjectInclude;
type LoadedProject = Prisma.ProjectGetPayload<{ include: typeof projectInclude }>;

async function loadProject(tx: Tx, organizationId: string, id: string): Promise<LoadedProject> {
  const p = await tx.project.findFirst({ where: { id, organizationId }, include: projectInclude });
  if (!p) throw new DomainError('PROJECT_NOT_FOUND', 404);
  return p;
}

/** Positions of members who are still active; an inactive member is hidden at once, before the event lands (design T2). */
function livePositions(p: LoadedProject, active: Set<string>) {
  const owner = p.ownerUserId && active.has(p.ownerUserId) ? p.ownerUserId : null;
  const managers = p.positions.filter((x) => x.position === 'MANAGER' && active.has(x.userId)).map((x) => x.userId);
  const seniors = p.positions.filter((x) => x.position === 'SENIOR' && active.has(x.userId)).map((x) => x.userId);
  return { owner, managers, seniors };
}

async function rightsOf(tx: Tx, organizationId: string, userId: string, p: LoadedProject): Promise<Rights> {
  const ids = [p.ownerUserId, ...p.positions.map((x) => x.userId)].filter((x): x is string => !!x);
  const active = await activeMemberIds(tx, organizationId, ids);
  const live = livePositions(p, active);
  return projectRights(await memberAccess(tx, organizationId, userId), { createdBy: p.createdBy, ownerUserId: live.owner, managerIds: live.managers }, userId);
}

async function record(tx: Tx, p: { id: string; organizationId: string }, actorUserId: string | null, action: ProjectHistoryAction, details: object = {}) {
  await tx.projectHistory.create({ data: { projectId: p.id, organizationId: p.organizationId, actorUserId, action, details: details as Prisma.InputJsonValue } });
}

async function requireActive(tx: Tx, organizationId: string, userIds: string[]) {
  const active = await activeMemberIds(tx, organizationId, userIds);
  if (userIds.some((u) => !active.has(u))) throw new DomainError('POSITION_NOT_MEMBER', 400);
}

/** Next free generated code for this organisation code and start-date year, with the counter row locked (design, Concurrency). */
async function nextGeneratedCode(tx: Tx, organizationId: string, startDate: string): Promise<string> {
  const orgCode = await organizationCode(tx, organizationId);
  const year = startYear(startDate);
  await tx.$executeRaw`INSERT INTO "ProjectCodeCounter" ("organizationId", "orgCode", "year", "next") VALUES (${organizationId}, ${orgCode}, ${year}, 1) ON CONFLICT DO NOTHING`;
  const [row] = await tx.$queryRaw<{ next: number }[]>`
    SELECT "next" FROM "ProjectCodeCounter" WHERE "organizationId" = ${organizationId} AND "orgCode" = ${orgCode} AND "year" = ${year} FOR UPDATE`;
  let n = row!.next;
  let code = generatedCode(orgCode, year, n);
  // A person may have typed this code already; skip to the next free number.
  while (await tx.project.findFirst({ where: { organizationId, code }, select: { id: true } })) {
    n += 1;
    code = generatedCode(orgCode, year, n);
  }
  await tx.$executeRaw`UPDATE "ProjectCodeCounter" SET "next" = ${n + 1} WHERE "organizationId" = ${organizationId} AND "orgCode" = ${orgCode} AND "year" = ${year}`;
  return code;
}

/** Name and code are unique in the organisation (BR-5, BR-6): say which one is taken. The unique indexes still guard races. */
async function assertFree(tx: Tx, organizationId: string, excludeId: string | null, name?: string, code?: string | null) {
  const others = { organizationId, ...(excludeId ? { id: { not: excludeId } } : {}) };
  if (name !== undefined && (await tx.project.findFirst({ where: { ...others, name }, select: { id: true } }))) throw new DomainError('PROJECT_NAME_TAKEN', 409);
  if (code && (await tx.project.findFirst({ where: { ...others, code }, select: { id: true } }))) throw new DomainError('PROJECT_CODE_TAKEN', 409);
}

/** A unique-index conflict on (organizationId, name) or (organizationId, code). */
function takenError(err: unknown): DomainError | null {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') return null;
  const target = JSON.stringify(err.meta?.target ?? '');
  return new DomainError(target.includes('code') ? 'PROJECT_CODE_TAKEN' : 'PROJECT_NAME_TAKEN', 409);
}

function dateText(d: Date): string {
  return d.toISOString().slice(0, 10);
}

async function view(projects: LoadedProject[], active: Set<string>, rights?: Map<string, Rights>) {
  const people = new Set<string>();
  for (const p of projects) {
    people.add(p.createdBy);
    if (p.ownerUserId) people.add(p.ownerUserId);
    p.positions.forEach((x) => people.add(x.userId));
  }
  const profiles = await profilesOf([...people]);
  const person = (userId: string) => ({ userId, name: profiles.get(userId)?.name ?? '' });
  return projects.map((p) => {
    const live = livePositions(p, active);
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      description: p.description,
      startDate: dateText(p.startDate),
      status: p.status,
      archived: p.archivedAt !== null,
      archivedAt: p.archivedAt,
      owner: live.owner ? person(live.owner) : null,
      ownerMissing: !live.owner,
      managers: live.managers.map(person),
      seniors: live.seniors.map(person),
      createdBy: person(p.createdBy),
      createdAt: p.createdAt,
      ...(rights ? { rights: rights.get(p.id) } : {}),
    };
  });
}

async function activeAmong(tx: Tx, organizationId: string, projects: LoadedProject[]) {
  const ids = new Set<string>();
  for (const p of projects) {
    if (p.ownerUserId) ids.add(p.ownerUserId);
    p.positions.forEach((x) => ids.add(x.userId));
  }
  return activeMemberIds(tx, organizationId, [...ids]);
}

interface ProjectInput {
  name?: unknown;
  description?: unknown;
  startDate?: unknown;
  code?: unknown;
  ownerUserId?: unknown;
}

/** Field checks for create (all required fields) or edit (only fields present). */
function checkFields(input: ProjectInput, creating: boolean) {
  const fields: Record<string, FieldProblem> = {};
  const out: { name?: string; description?: string | null; startDate?: string; code?: string | null; ownerUserId?: string } = {};
  if (creating || input.name !== undefined) {
    const name = normaliseText(input.name);
    if (!name) fields.name = 'REQUIRED';
    else if (name.length > MAX_PROJECT_NAME_LENGTH) fields.name = 'TOO_LONG';
    else out.name = name;
  }
  if (creating || input.startDate !== undefined) {
    if (input.startDate === undefined || input.startDate === null || input.startDate === '') fields.startDate = 'REQUIRED';
    else if (!isDate(input.startDate)) fields.startDate = 'INVALID_DATE';
    else out.startDate = input.startDate as string;
  }
  if (input.description !== undefined) {
    const d = normaliseText(input.description);
    if (d.length > MAX_DESCRIPTION_LENGTH) fields.description = 'TOO_LONG';
    else out.description = d || null;
  }
  if (input.code !== undefined) {
    const c = normaliseText(input.code);
    if (c.length > MAX_PROJECT_CODE_LENGTH) fields.code = 'TOO_LONG';
    else if (!c && !creating) fields.code = 'REQUIRED'; // an existing project always has a code
    else out.code = c || null;
  }
  if (creating) {
    const o = normaliseText(input.ownerUserId);
    if (!o) fields.ownerUserId = 'REQUIRED';
    else out.ownerUserId = o;
  }
  if (Object.keys(fields).length) throw new DomainError('VALIDATION_FAILED', 400, { fields });
  return out;
}

export const projectRoutes: ServerRoute[] = [
  {
    method: 'GET',
    path: '/projects',
    options: {
      description: 'Every project of the organisation for every active member; archived ones in their own list (REQ-004 BR-2, AC-8, AC-12)',
      validate: { query: Joi.object({ archived: Joi.boolean().default(false) }) },
    },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { archived } = request.query as { archived: boolean };
      const { projects, active } = await withOrg(claims.sub, claims.orgId, async (tx) => {
        const projects = await tx.project.findMany({
          where: { organizationId: claims.orgId, archivedAt: archived ? { not: null } : null },
          include: projectInclude,
          orderBy: [{ startDate: 'desc' }, { code: 'asc' }],
        });
        return { projects, active: await activeAmong(tx, claims.orgId, projects) };
      });
      return { projects: await view(projects, active) };
    },
  },
  {
    method: 'POST',
    path: '/projects',
    options: {
      description: 'Create a project with name, start date and owner; code generated when absent (REQ-004 BR-3 to BR-7, AC-1 to AC-3)',
      validate: { payload: Joi.object().unknown(true).required() },
    },
    handler: async (request, h) => {
      const claims = requireActiveMember(request);
      const input = checkFields(request.payload as ProjectInput, true);
      try {
        const created = await withOrg(claims.sub, claims.orgId, async (tx) => {
          if (!canCreateProject(await memberAccess(tx, claims.orgId, claims.sub))) throw new DomainError('PROJECT_FORBIDDEN', 403);
          await requireActive(tx, claims.orgId, [input.ownerUserId!]);
          await assertFree(tx, claims.orgId, null, input.name, input.code);
          const code = input.code ?? (await nextGeneratedCode(tx, claims.orgId, input.startDate!));
          const p = await tx.project.create({
            data: {
              organizationId: claims.orgId,
              code,
              name: input.name!,
              description: input.description ?? null,
              startDate: new Date(input.startDate! + 'T00:00:00Z'),
              ownerUserId: input.ownerUserId!,
              createdBy: claims.sub,
            },
            include: projectInclude,
          });
          await record(tx, p, claims.sub, 'CREATED', { code: p.code, name: p.name, startDate: input.startDate, ownerUserId: p.ownerUserId });
          return p;
        });
        const [project] = await view([created], new Set([created.ownerUserId!]));
        return h.response({ project }).code(201);
      } catch (err) {
        throw takenError(err) ?? err;
      }
    },
  },
  {
    method: 'GET',
    path: '/projects/{id}',
    options: { description: 'Project details with positions, history and the caller rights (REQ-004 BR-18)', validate: { params: Joi.object({ id: ID.required() }) } },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { id } = request.params as { id: string };
      const { p, active, rights, history } = await withOrg(claims.sub, claims.orgId, async (tx) => {
        const p = await loadProject(tx, claims.orgId, id);
        const history = await tx.projectHistory.findMany({ where: { projectId: id, organizationId: claims.orgId }, orderBy: { at: 'desc' } });
        return { p, active: await activeAmong(tx, claims.orgId, [p]), rights: await rightsOf(tx, claims.orgId, claims.sub, p), history };
      });
      const [project] = await view([p], active, new Map([[p.id, rights]]));
      const actors = await profilesOf(history.map((x) => x.actorUserId).filter((x): x is string => !!x));
      return {
        project,
        history: history.map((x) => ({
          at: x.at,
          action: x.action,
          actor: x.actorUserId ? { userId: x.actorUserId, name: actors.get(x.actorUserId)?.name ?? '' } : null,
          details: x.details,
        })),
      };
    },
  },
  {
    method: 'PATCH',
    path: '/projects/{id}',
    options: {
      description: 'Edit name, description, start date or code: creator, owner, admin (REQ-004 BR-3 to BR-6, AC-4 to AC-6)',
      validate: { params: Joi.object({ id: ID.required() }), payload: Joi.object().unknown(true).min(1) },
    },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { id } = request.params as { id: string };
      const input = checkFields(request.payload as ProjectInput, false);
      try {
        await withOrg(claims.sub, claims.orgId, async (tx) => {
          const p = await loadProject(tx, claims.orgId, id);
          if (!(await rightsOf(tx, claims.orgId, claims.sub, p)).editDetails) throw new DomainError('PROJECT_FORBIDDEN', 403);
          const data: Prisma.ProjectUpdateInput = {};
          const changes: Record<string, { from: unknown; to: unknown }> = {};
          if (input.name !== undefined && input.name !== p.name) (data.name = input.name), (changes.name = { from: p.name, to: input.name });
          if (input.description !== undefined && input.description !== p.description)
            (data.description = input.description), (changes.description = { from: p.description, to: input.description });
          if (input.code !== undefined && input.code !== null && input.code !== p.code) (data.code = input.code), (changes.code = { from: p.code, to: input.code });
          if (input.startDate !== undefined && input.startDate !== dateText(p.startDate)) {
            // BR-7: the code already given stays when the start date changes.
            data.startDate = new Date(input.startDate + 'T00:00:00Z');
            changes.startDate = { from: dateText(p.startDate), to: input.startDate };
          }
          if (Object.keys(changes).length === 0) return;
          await assertFree(tx, claims.orgId, id, data.name as string | undefined, data.code as string | undefined);
          await tx.project.update({ where: { id }, data });
          await record(tx, p, claims.sub, 'UPDATED', changes);
        });
      } catch (err) {
        throw takenError(err) ?? err;
      }
      return { updated: true };
    },
  },
  {
    method: 'PUT',
    path: '/projects/{id}/owner',
    options: {
      description: 'Set the Project Owner, one active member (REQ-004 BR-9, BR-13, AC-7, AC-9)',
      validate: { params: Joi.object({ id: ID.required() }), payload: Joi.object({ userId: ID.required() }) },
    },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { id } = request.params as { id: string };
      const { userId } = request.payload as { userId: string };
      await withOrg(claims.sub, claims.orgId, async (tx) => {
        const p = await loadProject(tx, claims.orgId, id);
        if (!(await rightsOf(tx, claims.orgId, claims.sub, p)).editPositions) throw new DomainError('PROJECT_FORBIDDEN', 403);
        await requireActive(tx, claims.orgId, [userId]);
        if (p.ownerUserId === userId) return;
        await tx.project.update({ where: { id }, data: { ownerUserId: userId } });
        await record(tx, p, claims.sub, 'OWNER_SET', { from: p.ownerUserId, to: userId });
        await positionsEvent(tx, p, claims.sub, diff(p.ownerUserId ? [p.ownerUserId] : [], [userId], 'OWNER'));
      });
      return { ownerUserId: userId };
    },
  },
  {
    method: 'PUT',
    path: '/projects/{id}/positions',
    options: {
      description: 'Replace Project Managers and Project Seniors, active members only (REQ-004 BR-10, BR-11, AC-7)',
      validate: {
        params: Joi.object({ id: ID.required() }),
        payload: Joi.object({ managers: Joi.array().items(ID).max(200).required(), seniors: Joi.array().items(ID).max(200).required() }),
      },
    },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { id } = request.params as { id: string };
      const body = request.payload as { managers: string[]; seniors: string[] };
      const managers = [...new Set(body.managers)];
      const seniors = [...new Set(body.seniors)];
      await withOrg(claims.sub, claims.orgId, async (tx) => {
        const p = await loadProject(tx, claims.orgId, id);
        if (!(await rightsOf(tx, claims.orgId, claims.sub, p)).editPositions) throw new DomainError('PROJECT_FORBIDDEN', 403);
        await requireActive(tx, claims.orgId, [...managers, ...seniors]);
        await tx.projectPosition.deleteMany({ where: { projectId: id, organizationId: claims.orgId } });
        await tx.projectPosition.createMany({
          data: [
            ...managers.map((userId) => ({ projectId: id, organizationId: claims.orgId, userId, position: 'MANAGER' as const })),
            ...seniors.map((userId) => ({ projectId: id, organizationId: claims.orgId, userId, position: 'SENIOR' as const })),
          ],
        });
        const before = (kind: string) => p.positions.filter((x) => x.position === kind).map((x) => x.userId);
        await record(tx, p, claims.sub, 'POSITIONS_CHANGED', { managers: { from: before('MANAGER'), to: managers }, seniors: { from: before('SENIOR'), to: seniors } });
        await positionsEvent(tx, p, claims.sub, [...diff(before('MANAGER'), managers, 'MANAGER'), ...diff(before('SENIOR'), seniors, 'SENIOR')]);
      });
      return { managers, seniors };
    },
  },
  {
    method: 'POST',
    path: '/projects/{id}/status',
    options: {
      description: 'Publish, Hold, Close or Reopen (REQ-004 BR-14, BR-14b, BR-15, AC-10, AC-11, AC-17)',
      validate: { params: Joi.object({ id: ID.required() }), payload: Joi.object({ action: Joi.string().valid('PUBLISH', 'HOLD', 'CLOSE', 'REOPEN').required() }) },
    },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { id } = request.params as { id: string };
      const { action } = request.payload as { action: StatusAction };
      return withOrg(claims.sub, claims.orgId, async (tx) => {
        const p = await loadProject(tx, claims.orgId, id);
        if (!(await rightsOf(tx, claims.orgId, claims.sub, p)).changeStatus) throw new DomainError('PROJECT_FORBIDDEN', 403);
        if (p.archivedAt) throw new DomainError('PROJECT_ARCHIVED', 409); // design T6
        const to = nextStatus(p.status, action);
        if (!to) throw new DomainError('PROJECT_STATUS_NOT_ALLOWED', 409);
        if (to !== p.status) {
          await tx.project.update({ where: { id }, data: { status: to } });
          await record(tx, p, claims.sub, 'STATUS_CHANGED', { from: p.status, to, action });
          const payload: ProjectStatusChangedV1 = { organizationId: claims.orgId, projectId: id, from: p.status, to, actorUserId: claims.sub, at: new Date().toISOString() };
          await publish(tx, { organizationId: claims.orgId, type: PROJECT_STATUS_CHANGED, aggregateId: id, payload });
        }
        return { status: to };
      });
    },
  },
  {
    method: 'POST',
    path: '/projects/{id}/archive',
    options: { description: 'Archive a closed project (REQ-004 BR-17, AC-12)', validate: { params: Joi.object({ id: ID.required() }) } },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { id } = request.params as { id: string };
      await withOrg(claims.sub, claims.orgId, async (tx) => {
        const p = await loadProject(tx, claims.orgId, id);
        if (!(await rightsOf(tx, claims.orgId, claims.sub, p)).archive) throw new DomainError('PROJECT_FORBIDDEN', 403);
        if (!canArchive(p.status, p.archivedAt !== null)) throw new DomainError(p.archivedAt ? 'PROJECT_ARCHIVED' : 'PROJECT_NOT_CLOSED', 409);
        await tx.project.update({ where: { id }, data: { archivedAt: new Date() } });
        await record(tx, p, claims.sub, 'ARCHIVED');
      });
      return { archived: true };
    },
  },
  {
    method: 'POST',
    path: '/projects/{id}/restore',
    options: { description: 'Restore an archived project (REQ-004 BR-17, AC-12)', validate: { params: Joi.object({ id: ID.required() }) } },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { id } = request.params as { id: string };
      await withOrg(claims.sub, claims.orgId, async (tx) => {
        const p = await loadProject(tx, claims.orgId, id);
        if (!(await rightsOf(tx, claims.orgId, claims.sub, p)).archive) throw new DomainError('PROJECT_FORBIDDEN', 403);
        if (!p.archivedAt) throw new DomainError('PROJECT_NOT_ARCHIVED', 409);
        await tx.project.update({ where: { id }, data: { archivedAt: null } });
        await record(tx, p, claims.sub, 'RESTORED');
      });
      return { archived: false };
    },
  },
];
