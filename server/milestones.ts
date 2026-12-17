/* The moments in a game worth telling someone about: its first upload and its final whistle. */
import type { GameHeader, LogEntry } from '../src/analytics/log.ts';
import type { Sql } from './sql.ts';
import { gamesPlayedBy, progressOf, saveLog, type Progress } from './store.ts';

export type Milestone =
  | { kind: 'started'; clientId: string; build: string; gamesByClient: number }
  | { kind: 'finished'; clientId: string; won: boolean; score: number };

export type Announce = (m: Milestone) => void;

const isOver = (p: Progress | null) => p?.phase === 'won' || p?.phase === 'lost';

/* Compares the game before and after the save, so a resent batch reaches no milestone twice.
   Two uploads of one game racing each other could; a duplicate ping is the whole cost. */
export async function saveAndFindMilestones(sql: Sql, game: GameHeader, entries: LogEntry[]): Promise<Milestone[]> {
  const before = await progressOf(sql, game.gameId);
  await saveLog(sql, game, entries);
  const after = await progressOf(sql, game.gameId);

  const reached: Milestone[] = [];
  if (!before) reached.push({ kind: 'started', clientId: game.clientId, build: game.build, gamesByClient: await gamesPlayedBy(sql, game.clientId) });
  if (after && isOver(after) && !isOver(before)) reached.push({ kind: 'finished', clientId: game.clientId, won: after.phase === 'won', score: after.score ?? 0 });
  return reached;
}
