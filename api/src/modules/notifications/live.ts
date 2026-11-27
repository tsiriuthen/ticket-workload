import { EventEmitter } from 'node:events';

/**
 * In-process fan-out to open notification streams (REQ-008 BR-12, design T4). A handler emits after its transaction
 * commits; each open `/notifications/stream` listens for its user. With several API processes a shared channel
 * (PostgreSQL LISTEN/NOTIFY) would replace this, without changing the API.
 */
export interface LiveNotification {
  id: string;
  organizationId: string | null;
  userId: string;
  type: string;
  data: unknown;
  actorUserId: string | null;
  createdAt: string;
}

const bus = new EventEmitter();
bus.setMaxListeners(0);

export function emitLive(rows: LiveNotification[]): void {
  for (const row of rows) bus.emit(`user:${row.userId}`, row);
}

/** Listen for one user; returns the function that stops listening. */
export function onLive(userId: string, listener: (row: LiveNotification) => void): () => void {
  bus.on(`user:${userId}`, listener);
  return () => bus.off(`user:${userId}`, listener);
}
