import type { Tx } from '../../shared/db.ts';
import { DomainError } from '../../shared/errors.ts';
import { timingFor, type SubscriptionTiming } from './domain/trial.ts';

/**
 * Called by `organizations` inside the transaction that creates an organisation (design.md, "How the
 * modules talk"). It is a function and not an event because an organisation must never exist without a
 * subscription. It writes only this module's own tables, through the caller's transaction, which must
 * already be bound to the new organisation (app.org_id).
 */
export async function startSubscription(
  tx: Tx,
  input: { organizationId: string; userId: string; packageCode: string; now: Date },
): Promise<SubscriptionTiming & { trialGranted: boolean }> {
  const pkg = await tx.package.findUnique({ where: { code: input.packageCode } });
  if (!pkg) {
    throw new DomainError('UNKNOWN_PACKAGE', 400);
  }
  // One trial per account (BR-16). The primary key on userId decides a race: of two organisations created
  // at the same time by one account, exactly one gets the trial (design.md, concurrency).
  const claimed = await tx.$queryRaw<{ userId: string }[]>`
    INSERT INTO "TrialClaim" ("userId", "organizationId", "claimedAt")
    VALUES (${input.userId}, ${input.organizationId}, ${input.now})
    ON CONFLICT ("userId") DO NOTHING
    RETURNING "userId"`;
  const trialGranted = claimed.length === 1;
  const timing = timingFor(trialGranted, input.now);
  await tx.subscription.create({
    data: { organizationId: input.organizationId, packageCode: pkg.code, ...timing },
  });
  return { ...timing, trialGranted };
}
