/**
 * The state machine behind every data load on screen (REQ-014, design T1). Kept free of Angular so the
 * unit tests can run it with plain Node.
 *
 * - `loading` from the start and on every load, so the skeleton shows at once (BR-5) and on reload (BR-12)
 * - `ready` when the data arrived; whether it is empty is up to the part (BR-9, BR-10)
 * - `failed` when it did not; `retry()` runs the same load again (BR-11)
 */
export type LoadState = 'loading' | 'ready' | 'failed';

interface Job<T> {
  fetch: () => Promise<T>;
  apply: (value: T) => void;
}

export class LoadRunner {
  private seq = 0;
  private last: Job<unknown> | null = null;

  private readonly setState: (state: LoadState) => void;

  constructor(setState: (state: LoadState) => void) {
    this.setState = setState;
  }

  /** Fetch, then apply the answer only if no newer load started meanwhile. */
  async load<T>(fetch: () => Promise<T>, apply: (value: T) => void): Promise<void> {
    this.last = { fetch, apply } as Job<unknown>;
    const n = ++this.seq;
    this.setState('loading');
    let value: T;
    try {
      value = await fetch();
    } catch (err) {
      if (n !== this.seq) return;
      // An expired session is handled by the auth interceptor, which logs out; never show it as a failure (T4).
      if (isUnauthorized(err)) return;
      this.setState('failed');
      return;
    }
    if (n !== this.seq) return;
    apply(value);
    this.setState('ready');
  }

  /** Run the last load again (the Try again button). */
  retry(): Promise<void> {
    const job = this.last;
    return job ? this.load(job.fetch, job.apply) : Promise.resolve();
  }
}

function isUnauthorized(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { status?: unknown }).status === 401;
}
