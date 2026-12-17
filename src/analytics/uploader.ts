/* Sends log entries to the analytics server. Best effort: the game never waits on it,
   and failures just leave entries queued for the next attempt. The server ignores
   duplicate (gameId, seq) pairs, so resending is always safe. */
import type { GameHeader, LogEntry, UploadBody } from './log.ts';

/* keepalive fetch and sendBeacon cap a body at 64 KiB; an entry is a few KiB */
const MAX_BATCH = 8;

interface Pending {
  header: GameHeader;
  entries: LogEntry[];
}

export class Uploader {
  private readonly games = new Map<string, Pending>();
  private inFlight = false;
  private again = false;

  private readonly url: string;

  constructor(url: string) {
    this.url = url;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.beaconAll();
    });
  }

  push(header: GameHeader, entry: LogEntry): void {
    let g = this.games.get(header.gameId);
    if (!g) { g = { header, entries: [] }; this.games.set(header.gameId, g) }
    g.entries.push(entry);
    void this.flush();
  }

  private bodyOf(g: Pending, entries: LogEntry[]): string {
    const body: UploadBody = { game: g.header, entries };
    return JSON.stringify(body);
  }

  private async flush(): Promise<void> {
    if (this.inFlight) { this.again = true; return }
    this.inFlight = true;
    try {
      for (const g of this.games.values()) {
        while (g.entries.length) {
          const batch = g.entries.slice(0, MAX_BATCH);
          const res = await fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true, body: this.bodyOf(g, batch) });
          if (!res.ok) return;
          g.entries.splice(0, batch.length);
        }
      }
    } catch {
      /* offline or no server: keep the queue */
    } finally {
      this.inFlight = false;
      if (this.again) { this.again = false; void this.flush() }
    }
  }

  /* The page may be closing: hand what is left to the browser. Entries stay queued
     because a hidden tab can come back, and resending is harmless. */
  private beaconAll(): void {
    for (const g of this.games.values()) {
      for (let i = 0; i < g.entries.length; i += MAX_BATCH)
        navigator.sendBeacon(this.url, new Blob([this.bodyOf(g, g.entries.slice(i, i + MAX_BATCH))], { type: 'application/json' }));
    }
  }
}
