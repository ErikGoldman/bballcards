import type { Game, GameEvent } from '../engine/game.ts';
import type { Action, Decision, GameHeader, LogEntry, LoggedEvent } from './log.ts';
import { diff } from './diff.ts';

export type EntrySink = (header: GameHeader, entry: LogEntry) => void;

function decisionOf(game: Game): Decision | null {
  const S = game.state, p = S.p;
  if (S.phase !== 'play' || !p) return null;
  return {
    hand: p.hand.map((card, i) => {
      const check = game.canPlay(i);
      return { card, cost: game.costOf(card), playable: check.ok, ...(check.ok ? {} : { reason: check.reason }), effect: game.effectOf(card) };
    }),
    forecast: game.forecast(),
    pressLeft: game.pressLeft(),
    lockdown: game.lock(),
  };
}

const forLog = (events: GameEvent[]): LoggedEvent[] => events.map(({ s: _pose, ...rest }) => rest);

/* Returns a Game whose actions are logged to sink. Actions that change nothing are not logged. */
export function recordGame(game: Game, header: GameHeader, sink: EntrySink, clock: () => number = Date.now): Game {
  const t0 = clock();
  let seq = 0;
  function record(action: Action, perform: () => GameEvent[]): GameEvent[] {
    const decision = decisionOf(game);
    const before = structuredClone(game.state);
    const events = perform();
    if (events.length) {
      const state = structuredClone(game.state);
      sink(header, { seq: seq++, ms: clock() - t0, action, decision, events: forLog(events), changes: diff(before, state), state });
    }
    return events;
  }
  return {
    get state() { return game.state },
    snap: game.snap, lock: game.lock, canPlay: game.canPlay, costOf: game.costOf, effectOf: game.effectOf,
    pressLeft: game.pressLeft, forecast: game.forecast, closeOn: game.closeOn, fork: game.fork,
    start: () => record({ type: 'start' }, game.start),
    playCard: (i: number) => {
      const card = game.state.p?.hand[i];
      return card ? record({ type: 'play', index: i, card }, () => game.playCard(i)) : [];
    },
    endBeat: () => record({ type: 'endBeat' }, game.endBeat),
    shoot: () => record({ type: 'shoot' }, game.shoot),
    next: () => record({ type: 'next' }, game.next),
  };
}
