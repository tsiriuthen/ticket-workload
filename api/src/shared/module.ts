import type { Server } from '@hapi/hapi';
import type { AppConfig } from '../config.ts';
import type { EventBus } from './events/event-bus.ts';

/**
 * A feature module: its own routes, domain rules, tables and event subscriptions.
 *
 * Rules that keep a module extractable into a service (checked by src/architecture.test.ts):
 *   - a module imports only from src/shared and from itself
 *   - the one exception is another module's `contracts.ts`: event names and payload types, plus a few
 *     functions that must run inside the caller's transaction (each one says why in its comment)
 *   - modules never read or write another module's tables
 */
export interface AppModule {
  name: string;
  register(server: Server, ctx: ModuleContext): Promise<void> | void;
}

export interface ModuleContext {
  config: AppConfig;
  events: EventBus;
}
