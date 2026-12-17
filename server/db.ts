import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { GameHeader, LogEntry } from '../src/analytics/log.ts';

/* One row per game and per logged action.
   entries.data holds the whole LogEntry as JSON; the other entry columns are
   copies of fields that queries filter on. */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  build TEXT NOT NULL,
  schema INTEGER NOT NULL,
  seed INTEGER NOT NULL,
  started_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  phase TEXT,
  score INTEGER,
  last_seq INTEGER,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS games_build ON games(build);
CREATE TABLE IF NOT EXISTS entries (
  game_id TEXT NOT NULL REFERENCES games(id),
  seq INTEGER NOT NULL,
  ms INTEGER NOT NULL,
  action TEXT NOT NULL,
  card TEXT,
  data TEXT NOT NULL,
  PRIMARY KEY (game_id, seq)
);
`;

export type Db = ReturnType<typeof openDb>;

export function openDb(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);

  const insertGame = db.prepare(`INSERT OR IGNORE INTO games (id, session_id, client_id, build, schema, seed, started_at, received_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertEntry = db.prepare('INSERT OR IGNORE INTO entries (game_id, seq, ms, action, card, data) VALUES (?, ?, ?, ?, ?, ?)');
  /* entries can arrive out of order; only a later one moves the game's progress */
  const advanceGame = db.prepare(`UPDATE games SET phase = ?, score = ?, last_seq = ?, updated_at = ?
    WHERE id = ? AND coalesce(last_seq, -1) < ?`);

  return {
    db,
    saveLog(h: GameHeader, entries: LogEntry[]): void {
      const now = new Date().toISOString();
      db.exec('BEGIN');
      try {
        insertGame.run(h.gameId, h.sessionId, h.clientId, h.build, h.schema, h.seed, h.startedAt, now);
        for (const e of entries) {
          insertEntry.run(h.gameId, e.seq, e.ms, e.action.type, e.action.type === 'play' ? e.action.card : null, JSON.stringify(e));
          advanceGame.run(e.state.phase, e.state.score, e.seq, now, h.gameId, e.seq);
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
  };
}
