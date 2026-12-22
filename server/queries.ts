/* Read-side queries, shared by the API and the report CLI. Stats are per build,
   since numbers from different card values should not be mixed. */
import type { Sql } from './sql.ts';

/* the entry that ended a possession: the state then holds that possession's summary */
const POSSESSION_END = `e.action IN ('shoot', 'endBeat') AND json_extract(e.data, '$.state.phase') IN ('summary', 'won', 'lost')`;

export function builds(sql: Sql) {
  return sql.rows(`
    SELECT build, min(received_at) AS first_seen, count(*) AS games
    FROM games GROUP BY build ORDER BY first_seen DESC`);
}

export async function stats(sql: Sql, build: string) {
  const [games] = await sql.rows(`
    SELECT count(*) AS games,
           count(DISTINCT client_id) AS players,
           sum(phase IN ('won', 'lost')) AS finished,
           sum(phase = 'won') AS wins,
           avg(CASE WHEN phase IN ('won', 'lost') THEN score END) AS avg_final_score
    FROM games WHERE build = ?`, build);

  const possessions = await sql.rows(`
    SELECT json_extract(e.data, '$.state.summary.kind') AS kind,
           json_extract(e.data, '$.state.summary.zone') AS zone,
           count(*) AS n,
           sum(json_extract(e.data, '$.state.summary.made')) AS made,
           avg(json_extract(e.data, '$.state.summary.pct')) AS avg_pct,
           avg(json_extract(e.data, '$.state.p.beat')) AS avg_beat
    FROM entries e JOIN games g ON g.id = e.game_id
    WHERE g.build = ? AND ${POSSESSION_END}
    GROUP BY kind, zone ORDER BY n DESC`, build);

  /* how often a card was playable when the player acted, against how often it was played */
  const cards = await sql.rows(`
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
    ORDER BY played DESC`, build, build);

  return { build, games, possessions, cards, tutorial: await tutorialStats(sql, build) };
}

/* A run with no outcome was left in the middle: the tab was closed or reloaded. */
async function tutorialStats(sql: Sql, build: string) {
  const runs = await sql.rows(`
    SELECT opened_by, count(*) AS runs,
           sum(outcome = 'finished') AS finished, sum(outcome = 'skipped') AS skipped, sum(outcome IS NULL) AS left_open,
           avg(CASE WHEN outcome = 'finished' THEN json_extract(data, '$.endedMs') END) / 1000.0 AS avg_seconds_to_finish
    FROM tutorial_runs WHERE build = ?
    GROUP BY opened_by ORDER BY runs DESC`, build);

  /* One row per step: how many runs got to it, how many stopped on it, and how long it was up.
     A step was up until the next one came, or until the run ended on it; a run left open on it has no time. */
  const steps = await sql.rows(`
    SELECT r.opened_by, s.key + 1 AS step, s.value AS title, count(*) AS shown,
           sum(s.key = r.reached - 1 AND r.outcome = 'skipped') AS skipped_here,
           sum(s.key = r.reached - 1 AND r.outcome IS NULL) AS left_here,
           avg(coalesce(json_extract(r.data, '$.shownMs[' || (s.key + 1) || ']'), json_extract(r.data, '$.endedMs'))
               - json_extract(r.data, '$.shownMs[' || s.key || ']')) / 1000.0 AS avg_seconds
    FROM tutorial_runs r, json_each(r.data, '$.steps') s
    WHERE r.build = ? AND s.key < r.reached
    GROUP BY r.opened_by, s.key, s.value ORDER BY r.opened_by, s.key`, build);

  return { runs, steps };
}

export function listGames(sql: Sql, limit: number) {
  return sql.rows(`
    SELECT id, client_id, started_at, updated_at, build, phase, score, last_seq + 1 AS actions
    FROM games ORDER BY started_at DESC LIMIT ?`, limit);
}

/* Everything logged for one game: its header fields and every entry. */
export async function gameLog(sql: Sql, id: string) {
  const [game] = await sql.rows('SELECT * FROM games WHERE id = ?', id);
  if (!game) return null;
  const entries = await sql.rows('SELECT data FROM entries WHERE game_id = ? ORDER BY seq', id);
  return {
    ...game,
    entries: entries.map(e => JSON.parse(String(e.data))),
  };
}
