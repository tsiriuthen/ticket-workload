import type { AppModule } from '../../shared/module.ts';
import { memberRoutes } from './members.routes.ts';
import { orgChartRoutes } from './org-chart.routes.ts';
import { organizationRoutes } from './organizations.routes.ts';

/**
 * Organisations: create, choose and switch, isolation (REQ-001 BR-10 to BR-15), and members, roles,
 * invitations and inactive members (REQ-002), and the OrgChart (REQ-003). Owns Organization, Membership, Invitation, Team.
 */
export const organizationsModule: AppModule = {
  name: 'organizations',
  register(server, { config }) {
    server.route([...organizationRoutes(config), ...memberRoutes, ...orgChartRoutes]);
  },
};
