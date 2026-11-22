import type { AppModule } from '../../shared/module.ts';
import { subscriptionRoutes } from './subscriptions.routes.ts';

/** Subscriptions: packages, trial and the package that takes effect (REQ-001 BR-16 to BR-19). Owns Package, Subscription, TrialClaim. */
export const subscriptionsModule: AppModule = {
  name: 'subscriptions',
  register(server) {
    server.route(subscriptionRoutes);
  },
};
