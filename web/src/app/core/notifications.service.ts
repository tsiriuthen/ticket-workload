import { HttpClient } from '@angular/common/http';
import { effect, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { loadable } from './loadable';
import { mergeNewest } from './notifications-merge';
import { SessionService } from './session.service';

/** One notification as the API lists it (REQ-008). `data` holds ids and the words to show; the web writes the sentence. */
export interface AppNotification {
  id: string;
  type: 'TICKET_STEP' | 'TASK_ALL_DONE' | 'TICKET_CANCELLED' | 'REMINDER' | 'DUE_TODAY' | 'DUE_SOON' | 'ROLES_CHANGED' | 'POSITION_CHANGED' | 'INVITED';
  data: Record<string, any>;
  actor: { userId: string; name: string } | null;
  createdAt: string;
  readAt: string | null;
}

interface Page {
  items: AppNotification[];
  unread: number;
  hasMore: boolean;
}

const RETRY_MS = [1_000, 2_000, 5_000, 10_000, 30_000];

/**
 * The bell's data and the live stream (REQ-008 BR-9 to BR-12, design T4). The stream is read with fetch, not
 * EventSource, so the Bearer token goes in a header and never in the URL. Each new notification reloads the first
 * page (it brings the actor's name); after a dropped connection it reconnects and reloads, so nothing is missed.
 *
 * REQ-014 (design T5): only the first load goes through `view`, so the panel shows the skeleton or the failure
 * block. Live updates and the reconnect catch-up merge into the list without a skeleton and fail silently (S1, S4);
 * "Show more" has its own state for one skeleton row under the list (S2).
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);

  readonly items = signal<AppNotification[]>([]);
  readonly unread = signal(0);
  readonly hasMore = signal(false);
  /** The live stream is open. */
  readonly live = signal(false);
  /** First load of the list (REQ-014). */
  readonly view = loadable();
  /** "Show more" was pressed at least once, and its state (REQ-014 S2). */
  readonly moreAsked = signal(false);
  readonly moreView = loadable();

  private abort: AbortController | null = null;
  private retry = 0;

  constructor() {
    // Open the stream while an active organisation is chosen; switching organisation reloads the whole page.
    effect(() => {
      const token = this.session.token();
      const active = this.session.organization()?.status === 'ACTIVE';
      this.stop();
      if (token && active) {
        void this.firstLoad();
        void this.connect(token);
      } else {
        this.items.set([]);
        this.unread.set(0);
      }
    });
  }

  /** The first list after choosing an organisation: skeleton, then the list or the failure block (REQ-014). */
  private firstLoad(): Promise<void> {
    this.moreAsked.set(false);
    return this.view.load(
      () => firstValueFrom(this.http.get<Page>('/api/notifications')),
      (page) => {
        this.items.set(page.items);
        this.unread.set(page.unread);
        this.hasMore.set(page.hasMore);
      },
    );
  }

  /** A live event or a reconnect: merge the newest page in, with no skeleton (REQ-014 BR-13, S1). */
  async load(): Promise<void> {
    if (!this.view.ready()) {
      // the first list never arrived: this is still the first load
      await this.firstLoad();
      return;
    }
    try {
      const page = await firstValueFrom(this.http.get<Page>('/api/notifications'));
      this.items.update((list) => mergeNewest(list, page.items));
      this.unread.set(page.unread);
      // after "Show more" the older pages stay on screen, so the last "Show more" answer still says whether there are more
      if (!this.moreAsked()) this.hasMore.set(page.hasMore);
    } catch {
      // the bell stays as it was; the next event or reconnect tries again (REQ-014 S4)
    }
  }

  async loadMore(): Promise<void> {
    const last = this.items().at(-1);
    if (!last) return;
    this.moreAsked.set(true);
    await this.moreView.load(
      () => firstValueFrom(this.http.get<Page>('/api/notifications', { params: { before: last.createdAt } })),
      (page) => {
        this.items.update((list) => [...list, ...page.items.filter((n) => !list.some((x) => x.id === n.id))]);
        this.unread.set(page.unread);
        this.hasMore.set(page.hasMore);
      },
    );
  }

  async read(id: string): Promise<void> {
    const n = this.items().find((x) => x.id === id);
    if (!n || n.readAt) return;
    const r = await firstValueFrom(this.http.post<{ unread: number }>(`/api/notifications/${id}/read`, {}));
    this.items.update((list) => list.map((x) => (x.id === id ? { ...x, readAt: new Date().toISOString() } : x)));
    this.unread.set(r.unread);
  }

  async readAll(): Promise<void> {
    await firstValueFrom(this.http.post('/api/notifications/read-all', {}));
    const now = new Date().toISOString();
    this.items.update((list) => list.map((x) => ({ ...x, readAt: x.readAt ?? now })));
    this.unread.set(0);
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`/api/notifications/${id}`));
    const gone = this.items().find((x) => x.id === id);
    this.items.update((list) => list.filter((x) => x.id !== id));
    if (gone && !gone.readAt) this.unread.update((n) => Math.max(0, n - 1));
  }

  private stop(): void {
    this.abort?.abort();
    this.abort = null;
    this.live.set(false);
  }

  private async connect(token: string): Promise<void> {
    const abort = new AbortController();
    this.abort = abort;
    try {
      const res = await fetch('/api/notifications/stream', { headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' }, signal: abort.signal });
      if (res.status === 401) {
        this.session.logOut();
        return;
      }
      if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
      this.live.set(true);
      if (this.retry > 0) await this.load(); // reconnected: catch up on anything sent while away
      this.retry = 0;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        let end: number;
        while ((end = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          if (block.split('\n').some((line) => line === 'event: notification')) void this.load();
        }
      }
    } catch {
      if (abort.signal.aborted) return;
    }
    if (abort.signal.aborted || this.abort !== abort) return;
    this.live.set(false);
    const wait = RETRY_MS[Math.min(this.retry, RETRY_MS.length - 1)]!;
    this.retry++;
    setTimeout(() => {
      if (this.abort === abort) void this.connect(token);
    }, wait);
  }
}
