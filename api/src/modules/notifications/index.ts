import { prisma } from '../../shared/db.ts';
import type { AppModule } from '../../shared/module.ts';
import { keepSince } from './domain/recipients.ts';
import { subscribeNotifications } from './handlers.ts';
import { notificationRoutes } from './notifications.routes.ts';

const CLEANUP_EVERY_MS = 6 * 3_600_000;

/** REQ-008 BR-13: remove notifications older than 30 days, across organisations (policy notification_cleanup). */
export async function cleanupNotifications(now = new Date()): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.job', 'notifications-cleanup', true)`;
    const { count } = await tx.notification.deleteMany({ where: { createdAt: { lt: keepSince(now) } } });
    return count;
  });
}

/**
 * Web notifications (REQ-008): the bell, the live stream and the 30-day clean-up. Owns Notification and only
 * listens to other modules' events (design T1).
 */
export const notificationsModule: AppModule = {
  name: 'notifications',
  register(server, { events }) {
    server.route(notificationRoutes);
    subscribeNotifications(events);

    // The clean-up runs only in a started server, so tests that inject requests start no timers.
    let timer: NodeJS.Timeout | undefined;
    const run = () => cleanupNotifications().catch((err) => server.logger.error(err, 'notification clean-up failed'));
    server.events.on('start', () => {
      void run();
      timer = setInterval(run, CLEANUP_EVERY_MS);
    });
    server.events.on('stop', () => clearInterval(timer));
  },
};
