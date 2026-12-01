import { computed, signal, type Signal } from '@angular/core';
import { LoadRunner, type LoadState } from './load-runner';

export type { LoadState } from './load-runner';

/** One part of a page that loads data (REQ-014, design T1). */
export interface Loadable {
  readonly state: Signal<LoadState>;
  readonly loading: Signal<boolean>;
  readonly ready: Signal<boolean>;
  readonly failed: Signal<boolean>;
  /** Fetch, then apply the answer to the part's own signals if this is still the newest load. */
  load<T>(fetch: () => Promise<T>, apply: (value: T) => void): Promise<void>;
  /** Run the last load again. */
  retry(): Promise<void>;
}

export function loadable(): Loadable {
  const state = signal<LoadState>('loading');
  const runner = new LoadRunner((s) => state.set(s));
  return {
    state: state.asReadonly(),
    loading: computed(() => state() === 'loading'),
    ready: computed(() => state() === 'ready'),
    failed: computed(() => state() === 'failed'),
    load: (fetch, apply) => runner.load(fetch, apply),
    retry: () => runner.retry(),
  };
}
