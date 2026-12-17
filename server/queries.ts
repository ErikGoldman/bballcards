/* Read-side queries, shared by the HTTP API and the report CLI. Stats are per build,
   since numbers from different card values should not be mixed. */
import type { Db } from './db.ts';

/* the entry that ended a possession: the state then holds that possession's summary */
const POSSESSION_END = `e.action IN ('shoot', 'endBeat') AND json_extract(e.data, '$.state.phase') IN ('summary', 'won', 'lost')`;

export function builds({ db }: Db) {
  return db.prepare(`
    SELECT build, min(received_at) AS first_seen, count(*) AS games
    FROM games GROUP BY build ORDER BY first_seen DESC`).all();
}

export function stats({ db }: Db, build: string) {
  const games = db.prepare(`
    SELECT count(*) AS games,
           count(DISTINCT client_id) AS players,
           sum(phase IN ('won', 'lost')) AS finished,
           sum(phase = 'won') AS wins,
           avg(CASE WHEN phase IN ('won', 'lost') THEN score END) AS avg_final_score
    FROM games WHERE build = ?`).get(build);

  const possessions = db.prepare(`
    SELECT json_extract(e.data, '$.state.summary.kind') AS kind,
           json_extract(e.data, '$.state.summary.zone') AS zone,
           count(*) AS n,
           sum(json_extract(e.data, '$.state.summary.made')) AS made,
           avg(json_extract(e.data, '$.state.summary.pct')) AS avg_pct,
           avg(json_extract(e.data, '$.state.p.beat')) AS avg_beat
    FROM entries e JOIN games g ON g.id = e.game_id
    WHERE g.build = ? AND ${POSSESSION_END}
    GROUP BY kind, zone ORDER BY n DESC`).all(build);

  /* how often a card was playable when the player acted, against how often it was played */
  const cards = db.prepare(`
    WITH offered AS (
      SELECT json_extract(h.value, '$.card') AS hand_card, count(*) AS n
      FROM entries e JOIN games g ON g.id = e.game_id, json_each(e.data, '$.decision.hand') h
      WHERE g.build = ? AND json_extract(h.value, '$.playable')
      GROUP BY hand_card
    ), played AS (
      SELECT e.card, count(*) AS n
      FROM entries e JOIN games g ON g.id = e.game_id
      WHERE g.build = ? AND e.action = 'play'
      GROUP BY e.card
    )
    SELECT offered.hand_card AS card, offered.n AS playable_seen, coalesce(played.n, 0) AS played
    FROM offered LEFT JOIN played ON played.card = offered.hand_card
    ORDER BY played DESC`).all(build, build);

  return { build, games, possessions, cards };
}

export function listGames({ db }: Db, limit: number) {
  return db.prepare(`
    SELECT id, client_id, started_at, updated_at, build, phase, score, last_seq + 1 AS actions
    FROM games ORDER BY started_at DESC LIMIT ?`).all(limit);
}

/* Everything logged for one game: its header fields and every entry. */
export function gameLog({ db }: Db, id: string) {
  const game = db.prepare(`
    SELECT * FROM games WHERE id = ?`).get(id);
  if (!game) return null;
  const entries = db.prepare('SELECT data FROM entries WHERE game_id = ? ORDER BY seq').all(id);
  return {
    ...game,
    entries: entries.map(e => JSON.parse(String(e.data))),
  };
}
