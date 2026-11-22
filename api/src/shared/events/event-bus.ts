import { Prisma } from '@prisma/client';
import { prisma, type Tx } from '../db.ts';
import { nextAttemptDelayMs } from './backoff.ts';

/**
 * Module-to-module communication.
 *
 * A module publishes an event by writing it to the outbox *inside its own business transaction*
 * (`publish`). The dispatcher later delivers it to every subscribed module, in this process.
 *
 * Why an outbox even inside a monolith: the same code keeps working when a module is extracted
 * into its own service. Only the dispatcher's transport changes (in-process call -> HTTP or a
 * message broker); publishers and consumers stay the same, and consumers are already idempotent.
 */

export interface DomainEvent<P = unknown> {
  id: string;
  type: string;
  organizationId: string;
  payload: P;
}

export type EventHandler<P = unknown> = (event: DomainEvent<P>) => Promise<void>;

interface Subscription {
  consumer: string;
  handler: EventHandler;
}

export interface Logger {
  info: (msg: string) => void;
  warn: (msg: string) => void;
  error: (obj: unknown, msg?: string) => void;
}

/** Write an event in the caller's transaction. It is only delivered if that transaction commits. */
export async function publish(
  tx: Tx,
  event: { organizationId: string; type: string; aggregateId: string; payload: unknown },
): Promise<void> {
  await tx.outboxEvent.create({
    data: { ...event, payload: event.payload as Prisma.InputJsonValue },
  });
}

/**
 * Run a consumer's handler at most once per event.
 * The (eventId, consumer) row is inserted in the same transaction as the handler's writes,
 * so a redelivered event hits the primary key and the whole transaction rolls back.
 * Returns false when the event was already processed.
 */
export async function onceFor(
  eventId: string,
  consumer: string,
  organizationId: string,
  fn: (tx: Tx) => Promise<void>,
): Promise<boolean> {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.org_id', ${organizationId}, true)`;
      await tx.processedEvent.create({ data: { eventId, consumer } });
      await fn(tx);
    });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return false;
    }
    throw err;
  }
}

export class EventBus {
  private readonly subscriptions = new Map<string, Subscription[]>();
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;

  subscribe<P>(type: string, consumer: string, handler: EventHandler<P>): void {
    const list = this.subscriptions.get(type) ?? [];
    list.push({ consumer, handler: handler as EventHandler });
    this.subscriptions.set(type, list);
  }

  /** Deliver one batch of due events. Returns how many events were picked up. */
  async dispatchOnce(log: Logger, batchSize = 20): Promise<number> {
    return prisma.$transaction(
      async (tx) => {
        const events = await tx.$queryRaw<(DomainEvent & { attempts: number })[]>`
          SELECT "id", "organizationId", "type", "payload", "attempts"
          FROM "OutboxEvent"
          WHERE "publishedAt" IS NULL AND "nextAttemptAt" <= now()
          ORDER BY "createdAt"
          LIMIT ${batchSize}
          FOR UPDATE SKIP LOCKED`;

        for (const event of events) {
          try {
            for (const sub of this.subscriptions.get(event.type) ?? []) {
              await sub.handler(event);
            }
            await tx.outboxEvent.update({ where: { id: event.id }, data: { publishedAt: new Date() } });
          } catch (err) {
            const attempts = event.attempts + 1;
            const delay = nextAttemptDelayMs(attempts);
            await tx.outboxEvent.update({
              where: { id: event.id },
              data: {
                attempts,
                nextAttemptAt: new Date(Date.now() + delay),
                lastError: err instanceof Error ? err.message.slice(0, 500) : String(err),
              },
            });
            log.warn(`event ${event.id} (${event.type}) failed, attempt ${attempts}, retry in ${delay} ms`);
          }
        }
        return events.length;
      },
      { timeout: 60_000 },
    );
  }

  start(pollMs: number, log: Logger): void {
    const loop = async () => {
      if (this.stopped) return;
      try {
        const n = await this.dispatchOnce(log);
        this.timer = setTimeout(loop, n > 0 ? 0 : pollMs);
      } catch (err) {
        log.error(err, 'event dispatch failed');
        this.timer = setTimeout(loop, pollMs);
      }
    };
    log.info(`event dispatcher started, polling every ${pollMs} ms`);
    this.timer = setTimeout(loop, pollMs);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }
}
