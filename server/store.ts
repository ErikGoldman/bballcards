import type { GameHeader, LogEntry } from '../src/analytics/log.ts';
import type { TutorialRun } from '../src/analytics/tutorialLog.ts';
import type { Sql, Statement } from './sql.ts';

/* Three statements however many entries arrive, since D1 allows a free Worker only 50 queries a request.
   Resending is safe: a repeated game or (game, seq) is ignored. */
export function saveLog(sql: Sql, h: GameHeader, entries: LogEntry[]): Promise<void> {
  const now = new Date().toISOString();
  const statements: Statement[] = [{
    sql: `INSERT OR IGNORE INTO games (id, session_id, client_id, build, schema, seed, started_at, received_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [h.gameId, h.sessionId, h.clientId, h.build, h.schema, h.seed, h.startedAt, now],
  }];
  if (entries.length) {
    statements.push({
      sql: `INSERT OR IGNORE INTO entries (game_id, seq, ms, action, card, data)
        SELECT ?, e.value ->> '$.seq', e.value ->> '$.ms', e.value ->> '$.action.type',
               CASE WHEN e.value ->> '$.action.type' = 'play' THEN e.value ->> '$.action.card' END, e.value
        FROM json_each(?) e`,
      params: [h.gameId, JSON.stringify(entries)],
    });
    const latest = entries.reduce((a, b) => b.seq > a.seq ? b : a);
    /* entries can arrive out of order; only a later one moves the game's progress */
    statements.push({
      sql: `UPDATE games SET phase = ?, score = ?, last_seq = ?, updated_at = ?
        WHERE id = ? AND coalesce(last_seq, -1) < ?`,
      params: [latest.state.phase, latest.state.score, latest.seq, now, h.gameId, latest.seq],
    });
  }
  return sql.runTogether(statements);
}

/* A run arrives whole each time it gets further. Versions can arrive out of order or twice;
   only one that is further along than the stored one replaces it. */
export function saveTutorialRun(sql: Sql, run: TutorialRun): Promise<void> {
  const now = new Date().toISOString();
  return sql.runTogether([{
    sql: `INSERT INTO tutorial_runs (id, session_id, client_id, build, schema, opened_by, started_at, steps, reached, outcome, data, received_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET reached = excluded.reached, outcome = excluded.outcome, data = excluded.data, updated_at = excluded.updated_at
      WHERE excluded.reached > tutorial_runs.reached OR (tutorial_runs.outcome IS NULL AND excluded.outcome IS NOT NULL)`,
    params: [run.runId, run.sessionId, run.clientId, run.build, run.schema, run.openedBy, run.startedAt,
      run.steps.length, run.shownMs.length, run.outcome, JSON.stringify(run), now, now],
  }]);
}

export interface Progress { phase: string | null; score: number | null }

export async function progressOf(sql: Sql, gameId: string): Promise<Progress | null> {
  const [row] = await sql.rows('SELECT phase, score FROM games WHERE id = ?', gameId);
  return row ? row as unknown as Progress : null;
}

export async function gamesPlayedBy(sql: Sql, clientId: string): Promise<number> {
  const [row] = await sql.rows('SELECT count(*) AS n FROM games WHERE client_id = ?', clientId);
  return Number(row.n);
}
