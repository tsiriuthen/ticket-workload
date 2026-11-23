import type { ServerRoute } from '@hapi/hapi';
import Joi from 'joi';
import { requireActiveMember, requireOrgAdmin } from '../../shared/auth/jwt.ts';
import { prisma, withOrg } from '../../shared/db.ts';
import { DomainError } from '../../shared/errors.ts';
import { canChangePackage, isInTrial } from './domain/trial.ts';

export const subscriptionRoutes: ServerRoute[] = [
  {
    method: 'GET',
    path: '/packages',
    options: { description: 'Packages to choose from (REQ-001 BR-19). Sample list until REQ-011 is signed.' },
    handler: async () => {
      const packages = await prisma.package.findMany({ orderBy: { sortOrder: 'asc' } });
      return { packages: packages.map((p) => ({ code: p.code, name: p.name, isSample: p.isSample })) };
    },
  },
  {
    method: 'GET',
    path: '/subscription',
    options: { description: 'Trial and package of the chosen organisation (REQ-001 AC-16)' },
    handler: async (request) => {
      const claims = requireActiveMember(request);
      const sub = await withOrg(claims.sub, claims.orgId, (tx) => tx.subscription.findUnique({ where: { organizationId: claims.orgId } }));
      if (!sub) throw new DomainError('SUBSCRIPTION_NOT_FOUND', 404);
      const pkg = await prisma.package.findUnique({ where: { code: sub.packageCode } });
      return {
        packageCode: sub.packageCode,
        packageName: pkg?.name ?? sub.packageCode,
        packageIsSample: pkg?.isSample ?? false,
        trialEndsAt: sub.trialEndsAt,
        packageEffectiveAt: sub.packageEffectiveAt,
        inTrial: isInTrial(sub.trialEndsAt, new Date()),
      };
    },
  },
  {
    method: 'PUT',
    path: '/subscription/package',
    options: {
      description: 'Change the package during the trial; it still takes effect on day 91 (REQ-001 AC-17)',
      validate: { payload: Joi.object({ packageCode: Joi.string().max(64).required() }) },
    },
    handler: async (request) => {
      const claims = requireOrgAdmin(request);
      const { packageCode } = request.payload as { packageCode: string };
      const now = new Date();
      return withOrg(claims.sub, claims.orgId, async (tx) => {
        const pkg = await tx.package.findUnique({ where: { code: packageCode } });
        if (!pkg) throw new DomainError('UNKNOWN_PACKAGE', 400);
        const sub = await tx.subscription.findUnique({ where: { organizationId: claims.orgId } });
        if (!sub) throw new DomainError('SUBSCRIPTION_NOT_FOUND', 404);
        if (!canChangePackage(sub.trialEndsAt, now)) throw new DomainError('PACKAGE_CHANGE_ONLY_DURING_TRIAL', 409);
        // The trial end and the day-91 start stay as they were; only the package changes.
        const updated = await tx.subscription.update({ where: { organizationId: claims.orgId }, data: { packageCode: pkg.code } });
        return {
          packageCode: updated.packageCode,
          packageName: pkg.name,
          packageIsSample: pkg.isSample,
          trialEndsAt: updated.trialEndsAt,
          packageEffectiveAt: updated.packageEffectiveAt,
          inTrial: true,
        };
      });
    },
  },
];
