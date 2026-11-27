import { PassThrough } from 'node:stream';
import type { ServerRoute } from '@hapi/hapi';
import Joi from 'joi';
import { requireActiveMember } from '../../shared/auth/jwt.ts';
import { withOrg } from '../../shared/db.ts';
import { DomainError } from '../../shared/errors.ts';
import { profilesOf } from '../accounts/contracts.ts';
import { keepSince } from './domain/recipients.ts';
import { onLive, type LiveNotification } from './live.ts';

// REQ-008: the bell. RLS (policy notification_owner) keeps every read and change to the caller's own rows of the
// chosen organisation plus their invitations (BR-2, AC-8).

const PAGE = 30;
const KEEP_ALIVE_MS = 25_000; // design T4: a comment line keeps proxies from closing an idle stream

async function withActors<T extends { actorUserId: string | null }>(rows: T[]) {
  const names = await profilesOf([...new Set(rows.map((r) => r.actorUserId).filter((u): u is string => !!u))]);
  return rows.map(({ actorUserId, ...r }) => ({ ...r, actor: actorUserId ? { userId: actorUserId, name: names.get(actorUserId)?.name ?? '' } : null }));
}

export const notificationRoutes: ServerRoute[] = [
  {
    method: 'GET',
    path: '/notifications',
    options: {
      description: 'My notifications, newest first, 30 per page, kept 30 days, with the unread count (REQ-008 BR-9, BR-10, BR-13, AC-1, AC-15)',
      validate: { query: Joi.object({ before: Joi.date().iso() }) },
    },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { before } = request.query as { before?: Date };
      const since = keepSince(new Date());
      const { rows, unread } = await withOrg(claims.sub, claims.orgId, async (tx) => {
        const createdAt = { gte: since, ...(before ? { lt: before } : {}) };
        const [rows, unread] = await Promise.all([
          tx.notification.findMany({ where: { userId: claims.sub, createdAt }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: PAGE + 1 }),
          tx.notification.count({ where: { userId: claims.sub, readAt: null, createdAt: { gte: since } } }),
        ]);
        return { rows, unread };
      });
      const page = rows.slice(0, PAGE);
      const items = await withActors(page.map((r) => ({ id: r.id, type: r.type, data: r.data, actorUserId: r.actorUserId, createdAt: r.createdAt.toISOString(), readAt: r.readAt?.toISOString() ?? null })));
      return { items, unread, hasMore: rows.length > PAGE };
    },
  },
  {
    method: 'POST',
    path: '/notifications/{id}/read',
    options: { description: 'Mark one as read (REQ-008 BR-10)', validate: { params: Joi.object({ id: Joi.string().max(64).required() }) } },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const { id } = request.params as { id: string };
      const unread = await withOrg(claims.sub, claims.orgId, async (tx) => {
        const found = await tx.notification.findFirst({ where: { id, userId: claims.sub }, select: { id: true } });
        if (!found) throw new DomainError('NOTIFICATION_NOT_FOUND', 404);
        await tx.notification.updateMany({ where: { id, readAt: null }, data: { readAt: new Date() } });
        return tx.notification.count({ where: { userId: claims.sub, readAt: null, createdAt: { gte: keepSince(new Date()) } } });
      });
      return { unread };
    },
  },
  {
    method: 'POST',
    path: '/notifications/read-all',
    options: { description: 'Mark every one as read (REQ-008 BR-10, AC-7)' },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      await withOrg(claims.sub, claims.orgId, (tx) => tx.notification.updateMany({ where: { userId: claims.sub, readAt: null }, data: { readAt: new Date() } }));
      return { unread: 0 };
    },
  },
  {
    method: 'DELETE',
    path: '/notifications/{id}',
    options: { description: 'Delete one of mine (REQ-008 BR-13, AC-15)', validate: { params: Joi.object({ id: Joi.string().max(64).required() }) } },
    handler: async (request, h) => {
      const claims = requireActiveMember(request);
      const { id } = request.params as { id: string };
      const { count } = await withOrg(claims.sub, claims.orgId, (tx) => tx.notification.deleteMany({ where: { id, userId: claims.sub } }));
      if (count === 0) throw new DomainError('NOTIFICATION_NOT_FOUND', 404);
      return h.response().code(204);
    },
  },
  {
    method: 'GET',
    path: '/notifications/stream',
    options: {
      description: 'Server-Sent Events: each new notification as it happens (REQ-008 BR-12, AC-11, design T4)',
      timeout: { server: false, socket: false },
    },
    handler: (request, h) => {
      const claims = requireActiveMember(request);
      const stream = new PassThrough();
      const send = (row: LiveNotification) => {
        if (row.organizationId !== null && row.organizationId !== claims.orgId) return; // BR-2: another organisation
        const { userId: _u, organizationId: _o, ...rest } = row;
        stream.write(`event: notification\ndata: ${JSON.stringify(rest)}\n\n`);
      };
      const stop = onLive(claims.sub, send);
      const ping = setInterval(() => stream.write(': keep-alive\n\n'), KEEP_ALIVE_MS);
      const close = () => {
        clearInterval(ping);
        stop();
        stream.end();
      };
      request.raw.req.once('close', close);
      stream.write('retry: 5000\n: connected\n\n');
      return h
        .response(stream)
        .type('text/event-stream')
        .header('Cache-Control', 'no-cache, no-transform')
        .header('Content-Encoding', 'identity') // no gzip, which would hold events back
        .header('X-Accel-Buffering', 'no');
    },
  },
];
