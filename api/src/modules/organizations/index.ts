import type { AppModule } from '../../shared/module.ts';
import { memberRoutes } from './members.routes.ts';
import { organizationRoutes } from './organizations.routes.ts';

/**
 * Organisations: create, choose and switch, isolation (REQ-001 BR-10 to BR-15), and members, roles,
 * invitations and inactive members (REQ-002). Owns Organization, Membership, Invitation.
 */
export const organizationsModule: AppModule = {
  name: 'organizations',
  register(server, { config }) {
    server.route([...organizationRoutes(config), ...memberRoutes]);
  },
};
