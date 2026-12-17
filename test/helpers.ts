import { createGame, type Game } from '../src/engine/game.ts';
import { T } from '../src/engine/rules.ts';
import { mulberry32 } from '../src/engine/rng.ts';
import { LOG_SCHEMA, type GameHeader, type LogEntry } from '../src/analytics/log.ts';
import { recordGame } from '../src/analytics/recorder.ts';

export interface Recorded { header: GameHeader; entries: LogEntry[]; game: Game }

/* Plays a whole recorded game with a simple bot whose choices come from its own rng. */
export function playRecorded(seed: number): Recorded {
  const header: GameHeader = {
    schema: LOG_SCHEMA, gameId: 'g' + seed, sessionId: 's1', clientId: 'c1', build: 'test',
    seed, startedAt: new Date(0).toISOString(),
  };
  const entries: LogEntry[] = [];
  let clock = 0;
  const game = recordGame(createGame(mulberry32(seed)), header, (_h, e) => entries.push(e), () => clock += 250);
  const choose = mulberry32(seed ^ 0x5eed);
  game.start();
  while (game.state.phase !== 'won' && game.state.phase !== 'lost') {
    if (game.state.phase === 'summary') { game.next(); continue }
    const hand = game.state.p!.hand;
    const playable = hand.map((_, i) => i).filter(i => game.canPlay(i).ok);
    const r = choose();
    if (playable.length && r < 0.75) game.playCard(playable[Math.floor(choose() * playable.length)]);
    else if (game.state.p!.beat < T.beats && r < 0.9) game.endBeat();
    else game.shoot();
  }
  return { header, entries, game };
}
