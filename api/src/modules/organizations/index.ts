import type { AppModule } from '../../shared/module.ts';
import { organizationRoutes } from './organizations.routes.ts';

/** Organisations: create, choose and switch, membership and isolation (REQ-001 BR-10 to BR-15). Owns Organization, Membership. */
export const organizationsModule: AppModule = {
  name: 'organizations',
  register(server, { config }) {
    server.route(organizationRoutes(config));
  },
};
