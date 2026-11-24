import { randomUUID } from 'node:crypto';
import type { NotificationType, Prisma } from '@prisma/client';
import type { Tx } from '../../shared/db.ts';
import type { LiveNotification } from './live.ts';

export interface NewNotification {
  /** null only for invitations (REQ-008 BR-2, design T3) */
  organizationId: string | null;
  userId: string;
  type: NotificationType;
  data: Record<string, unknown>;
  actorUserId: string | null;
}

/**
 * Insert notifications as the system, inside the handler's transaction. `createMany` writes without RETURNING,
 * so only the insert policy applies (the row belongs to someone else, whom the select policy would hide).
 * Returns the rows to send live once the transaction commits.
 */
export async function insertNotifications(tx: Tx, rows: NewNotification[]): Promise<LiveNotification[]> {
  if (rows.length === 0) return [];
  const createdAt = new Date();
  const withIds = rows.map((r) => ({ ...r, id: randomUUID(), createdAt }));
  if (withIds.some((r) => r.organizationId === null)) {
    await tx.$executeRaw`SELECT set_config('app.notify_account', 'on', true)`; // policy notification_system_insert
  }
  await tx.notification.createMany({
    data: withIds.map((r) => ({ ...r, data: r.data as Prisma.InputJsonValue })),
  });
  return withIds.map((r) => ({ ...r, createdAt: createdAt.toISOString() }));
}
