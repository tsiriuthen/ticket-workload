import type { ServerRoute } from '@hapi/hapi';
import { Prisma } from '@prisma/client';
import Joi from 'joi';
import type { AppConfig } from '../../config.ts';
import { claimsOf, signToken } from '../../shared/auth/jwt.ts';
import { prisma } from '../../shared/db.ts';
import { DomainError } from '../../shared/errors.ts';
import { dummyHash, hashPassword, verifyPassword } from './domain/hashing.ts';
import { afterFailure, isLocked } from './domain/lockout.ts';
import { normaliseEmail, validateSignUp, type SignUpInput } from './domain/sign-up.ts';

/** One message for every login failure (REQ-001 BR-7, AC-7). The web app shows it in Thai or English. */
const LOGIN_FAILED = new DomainError('LOGIN_FAILED', 401);

export function accountRoutes(config: AppConfig): ServerRoute[] {
  const issue = (user: { id: string; email: string }) => signToken({ sub: user.id, email: user.email }, config.jwtSecret, config.jwtTtlSeconds);

  return [
    {
      method: 'POST',
      path: '/accounts',
      options: {
        auth: false,
        description: 'Sign up (REQ-001 AC-1 to AC-6). Returns an account token with no organisation chosen.',
        validate: { payload: Joi.object().unknown(true).required() },
      },
      handler: async (request, h) => {
        const result = validateSignUp(request.payload as SignUpInput);
        if (!result.ok) {
          throw new DomainError('VALIDATION_FAILED', 400, { fields: result.fields, failedPasswordChecks: result.failedPasswordChecks });
        }
        const { name, email, password, phone } = result.value;
        const passwordHash = await hashPassword(password);
        try {
          const user = await prisma.user.create({
            data: { name, email, phone, passwordHash, consentAcceptedAt: new Date() },
          });
          return h.response({ token: issue(user), user: { id: user.id, name: user.name, email: user.email } }).code(201);
        } catch (err) {
          // AC-6: the unique index on email also turns a double-clicked sign-up into this answer.
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            throw new DomainError('EMAIL_ALREADY_REGISTERED', 409);
          }
          throw err;
        }
      },
    },
    {
      method: 'POST',
      path: '/session',
      options: {
        auth: false,
        description: 'Log in (REQ-001 AC-7 to AC-9). Returns an account token; choose an organisation next.',
        validate: { payload: Joi.object({ email: Joi.string().allow('').required(), password: Joi.string().allow('').required() }) },
      },
      handler: async (request) => {
        const body = request.payload as { email: string; password: string };
        const now = new Date();
        const user = await prisma.user.findUnique({ where: { email: normaliseEmail(body.email) } });
        if (!user) {
          await verifyPassword(body.password, await dummyHash());
          throw LOGIN_FAILED;
        }
        // BR-8: while locked, even the right password is refused. The response is the same generic
        // failure so a locked account looks like any other failed login (see design.md, open point).
        if (isLocked(user.lockedUntil, now)) {
          throw LOGIN_FAILED;
        }
        if (!(await verifyPassword(body.password, user.passwordHash))) {
          // Atomic increment, so parallel wrong passwords cannot skip the lock (design: concurrency).
          const [row] = await prisma.$queryRaw<{ failedLoginCount: number }[]>`
            UPDATE "User" SET "failedLoginCount" = "failedLoginCount" + 1
            WHERE "id" = ${user.id}
            RETURNING "failedLoginCount"`;
          const outcome = afterFailure(row?.failedLoginCount ?? 1, now);
          if (outcome.lockedUntil) {
            await prisma.user.update({ where: { id: user.id }, data: outcome });
          }
          throw LOGIN_FAILED;
        }
        if (user.failedLoginCount !== 0 || user.lockedUntil) {
          await prisma.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } });
        }
        return { token: issue(user), user: { id: user.id, name: user.name, email: user.email } };
      },
    },
    {
      method: 'GET',
      path: '/me',
      handler: async (request) => {
        const claims = claimsOf(request);
        const user = await prisma.user.findUnique({ where: { id: claims.sub }, select: { id: true, name: true, email: true } });
        if (!user) throw new DomainError('LOGIN_FAILED', 401);
        return { user, organizationId: claims.orgId ?? null, roles: claims.roles ?? null, status: claims.status ?? null };
      },
    },
  ];
}
