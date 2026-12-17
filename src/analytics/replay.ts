import { createGame, type Game, type GameEvent } from '../engine/game.ts';
import { mulberry32 } from '../engine/rng.ts';
import type { Action, GameHeader, LogEntry } from './log.ts';

function perform(game: Game, action: Action): GameEvent[] {
  switch (action.type) {
    case 'start': return game.start();
    case 'play': return game.playCard(action.index);
    case 'endBeat': return game.endBeat();
    case 'shoot': return game.shoot();
    case 'next': return game.next();
  }
}

export type ReplayResult = { ok: true } | { ok: false; seq: number; reason: string };

/* Re-runs a logged game with the current engine. Only expected to match when running
   the code of header.build; otherwise read entry.state instead of replaying. */
export function replay(header: GameHeader, entries: LogEntry[]): ReplayResult {
  const game = createGame(mulberry32(header.seed));
  for (const entry of entries) {
    if (!perform(game, entry.action).length) return { ok: false, seq: entry.seq, reason: 'action did nothing' };
    if (JSON.stringify(game.state) !== JSON.stringify(entry.state)) return { ok: false, seq: entry.seq, reason: 'state differs' };
  }
  return { ok: true };
}
