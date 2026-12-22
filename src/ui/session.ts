/* The game on screen, and who may do what in it. Everything the player does goes through a session, so the tutorial can
   put a game of its own on the same screen with stricter terms. No DOM, so node code can use it. */
import type { Game, GameEvent, PlayCheck } from '../engine/game.ts';

/* What the player can choose to do during a beat. */
export type PlayerAction = { t: 'play'; i: number } | { t: 'endBeat' } | { t: 'shoot' };

export interface Session {
  readonly game: Game;
  /* The one place that says whether the player may do something, however they went about it. */
  check(action: PlayerAction): PlayCheck;
  /* true for an action the player is being asked for, which the screen then points at */
  wants(action: PlayerAction): boolean;
  perform(action: PlayerAction): GameEvent[];
}

export function performIn(game: Game, action: PlayerAction): GameEvent[] {
  switch (action.t) {
    case 'play': return game.playCard(action.i);
    case 'endBeat': return game.endBeat();
    case 'shoot': return game.shoot();
  }
}

/* An ordinary game: the rules decide, and nothing is asked for. */
export const freePlay = (game: Game): Session => ({
  game,
  check: action => action.t === 'play' ? game.canPlay(action.i) : { ok: true },
  wants: () => false,
  perform: action => performIn(game, action),
});
