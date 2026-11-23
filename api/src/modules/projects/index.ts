import { onceFor } from '../../shared/events/event-bus.ts';
import type { AppModule } from '../../shared/module.ts';
import { MEMBER_INACTIVATED, type MemberInactivatedV1 } from '../organizations/contracts.ts';
import { projectRoutes } from './projects.routes.ts';

/**
 * Projects (REQ-004): organisation-wide projects, positions, statuses, archive and history.
 * Owns Project, ProjectPosition, ProjectHistory and ProjectCodeCounter.
 */
export const projectsModule: AppModule = {
  name: 'projects',
  register(server, { events }) {
    server.route(projectRoutes);

    // REQ-004 BR-13: a member made inactive leaves every project position; the owner is cleared and the project
    // shows a warning until a new owner is set. Idempotent through onceFor (design, Concurrency).
    events.subscribe<MemberInactivatedV1>(MEMBER_INACTIVATED, 'projects', async (event) => {
      const { organizationId, userId } = event.payload;
      await onceFor(event.id, 'projects.leave-positions', organizationId, async (tx) => {
        const owned = await tx.project.findMany({ where: { organizationId, ownerUserId: userId }, select: { id: true } });
        for (const p of owned) {
          await tx.project.update({ where: { id: p.id }, data: { ownerUserId: null } });
          await tx.projectHistory.create({
            data: { projectId: p.id, organizationId, actorUserId: null, action: 'LEFT_BY_INACTIVE', details: { userId, position: 'OWNER' } },
          });
        }
        const held = await tx.projectPosition.findMany({ where: { organizationId, userId } });
        for (const pos of held) {
          await tx.projectHistory.create({
            data: { projectId: pos.projectId, organizationId, actorUserId: null, action: 'LEFT_BY_INACTIVE', details: { userId, position: pos.position } },
          });
        }
        await tx.projectPosition.deleteMany({ where: { organizationId, userId } });
      });
    });
  },
};
