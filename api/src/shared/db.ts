import { PrismaClient, type Prisma } from '@prisma/client';

// One database for the monolith. Each module owns its own tables (see prisma/schema.prisma sections)
// and never queries another module's tables; that keeps every module extractable with its data.
export const prisma = new PrismaClient();

export type Tx = Prisma.TransactionClient;

/**
 * Run `fn` in a transaction that row-level security sees as this user, with no organisation chosen.
 * set_config(..., true) is transaction-local, so the setting cannot leak to the next request
 * that reuses the pooled connection.
 */
export function withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>, email = ''): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`;
    // REQ-002: the invitee reads and answers invitations sent to their own email (policy invitation_own_email_*).
    await tx.$executeRaw`SELECT set_config('app.user_email', ${email}, true)`;
    return fn(tx);
  });
}

/**
 * Run `fn` in a transaction bound to one organisation (REQ-001 BR-15).
 * Policies compare each row's organizationId with app.org_id; when it is missing no organisation rows match.
 */
export function withOrg<T>(userId: string, organizationId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`;
    await tx.$executeRaw`SELECT set_config('app.org_id', ${organizationId}, true)`;
    return fn(tx);
  });
}

/** Bind an already open transaction to an organisation, e.g. right after creating it. */
export async function bindOrg(tx: Tx, organizationId: string): Promise<void> {
  await tx.$executeRaw`SELECT set_config('app.org_id', ${organizationId}, true)`;
}
