import { prisma } from '../../shared/db.ts';

/**
 * Read-only lookups that other modules need about accounts (REQ-002 design T1). They are functions and
 * not events because callers need the answer inside a request. They read only this module's User table,
 * and return no password data.
 */

export interface Profile {
  id: string;
  name: string;
  email: string;
  phone: string;
}

/** The account id for an email (stored lower-case and trimmed, REQ-001 I6), or null. */
export async function userIdByEmail(email: string): Promise<string | null> {
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { id: true } });
  return user?.id ?? null;
}

/** Name, email and phone for each id that exists. */
export async function profilesOf(userIds: string[]): Promise<Map<string, Profile>> {
  if (userIds.length === 0) return new Map();
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true, email: true, phone: true },
  });
  return new Map(users.map((u) => [u.id, u]));
}
