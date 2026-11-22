import type { AppModule } from '../../shared/module.ts';
import { accountRoutes } from './accounts.routes.ts';

/** Accounts: sign-up, password rules, login and lockout (REQ-001 BR-1 to BR-9). Owns User. */
export const accountsModule: AppModule = {
  name: 'accounts',
  register(server, { config }) {
    server.route(accountRoutes(config));
  },
};
