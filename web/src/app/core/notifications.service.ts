import { HttpClient } from '@angular/common/http';
import { effect, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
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

  private abort: AbortController | null = null;
  private retry = 0;

  constructor() {
    // Open the stream while an active organisation is chosen; switching organisation reloads the whole page.
    effect(() => {
      const token = this.session.token();
      const active = this.session.organization()?.status === 'ACTIVE';
      this.stop();
      if (token && active) {
        void this.load();
        void this.connect(token);
      } else {
        this.items.set([]);
        this.unread.set(0);
      }
    });
  }

  async load(): Promise<void> {
    try {
      const page = await firstValueFrom(this.http.get<Page>('/api/notifications'));
      this.items.set(page.items);
      this.unread.set(page.unread);
      this.hasMore.set(page.hasMore);
    } catch {
      // the bell stays as it was; the next event or reconnect tries again
    }
  }

  async loadMore(): Promise<void> {
    const last = this.items().at(-1);
    if (!last) return;
    const page = await firstValueFrom(this.http.get<Page>('/api/notifications', { params: { before: last.createdAt } }));
    this.items.update((list) => [...list, ...page.items.filter((n) => !list.some((x) => x.id === n.id))]);
    this.unread.set(page.unread);
    this.hasMore.set(page.hasMore);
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
