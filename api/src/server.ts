import { pathToFileURL } from 'node:url';
import Hapi from '@hapi/hapi';
import HapiPino from 'hapi-pino';
import { loadConfig, type AppConfig } from './config.ts';
import { accountsModule } from './modules/accounts/index.ts';
import { organizationsModule } from './modules/organizations/index.ts';
import { projectsModule } from './modules/projects/index.ts';
import { subscriptionsModule } from './modules/subscriptions/index.ts';
import { notificationsModule } from './modules/notifications/index.ts';
import { tasksModule } from './modules/tasks/index.ts';
import { registerJwtAuth } from './shared/auth/jwt.ts';
import { prisma } from './shared/db.ts';
import { DomainError } from './shared/errors.ts';
import { EventBus } from './shared/events/event-bus.ts';
import type { AppModule } from './shared/module.ts';

/** The modules this process runs. To extract one into a service, start another process with only that module. */
export const MODULES: AppModule[] = [accountsModule, organizationsModule, subscriptionsModule, projectsModule, tasksModule, notificationsModule];

export async function createServer(config: AppConfig, modules: AppModule[] = MODULES) {
  const server = Hapi.server({
    port: config.port,
    host: '0.0.0.0',
    routes: {
      cors: { origin: ['*'] },
      validate: {
        failAction: (_request, _h, err) => {
          throw err;
        },
      },
    },
  });

  await server.register({
    plugin: HapiPino,
    options: { level: config.logLevel, redact: ['req.headers.authorization', 'payload.password'] },
  });
  await registerJwtAuth(server, config.jwtSecret);

  // Business-rule violations become { code, message, details } with their HTTP status.
  // The web app shows text for each code in Thai or English (REQ-001 BR-20).
  server.ext('onPreResponse', (request, h) => {
    const response = request.response;
    if (response instanceof DomainError) {
      return h.response({ code: response.code, message: response.message, details: response.details }).code(response.status);
    }
    return h.continue;
  });

  server.route([
    { method: 'GET', path: '/health', options: { auth: false }, handler: () => ({ status: 'ok' }) },
    {
      method: 'GET',
      path: '/ready',
      options: { auth: false },
      handler: async (_request, h) => {
        try {
          await prisma.$queryRaw`SELECT 1`;
          return { status: 'ready', modules: modules.map((m) => m.name) };
        } catch {
          return h.response({ status: 'not-ready' }).code(503);
        }
      },
    },
  ]);

  const events = new EventBus();
  for (const module of modules) {
    await module.register(server, { config, events });
  }
  return { server, events };
}

async function main() {
  const config = loadConfig();
  const { server, events } = await createServer(config);
  await server.start();
  server.logger.info(`ticket-workload-api listening on ${server.info.uri} with modules: ${MODULES.map((m) => m.name).join(', ')}`);

  events.start(config.outboxPollMs, {
    info: (msg) => server.logger.info(msg),
    warn: (msg) => server.logger.warn(msg),
    error: (obj, msg) => server.logger.error(obj, msg),
  });

  const shutdown = async () => {
    events.stop();
    await server.stop({ timeout: 10_000 });
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
