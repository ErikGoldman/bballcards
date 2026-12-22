/* Live card previews: play the card on a fork and read what changed. */
import type { Game, Possession } from '../engine/game.ts';
import type { Side, Zone } from '../engine/rules.ts';

/* The numbers a card can move, as the player sees them. The hand and draw pile are left out on
   purpose: a fork keeps the real deck order, so its hand after a draw card would reveal the next cards. */
export interface Readout {
  energy: number;
  space: number;
  /* Space that survives if the beat settled now */
  kept: number;
  pressLeft: number;
  zone: Zone;
  offBalance: boolean;
  /* the way he tips, or last tipped */
  side: Side;
  pct: number;
  /* the shot's ceiling */
  cap: number;
}

/* null between possessions, when there is nothing to play */
export const possessionInPlay = (game: Game): Possession | null => game.state.phase === 'play' ? game.state.p : null;

export function readout(game: Game): Readout {
  const p = game.state.p;
  if (!p) throw new Error('No possession in progress');
  const f = game.forecast();
  return { energy: p.energy, space: p.space, kept: f.steal ? 0 : f.space, pressLeft: game.pressLeft(), zone: p.zone, offBalance: p.offBalance, side: p.side, pct: f.pct, cap: f.cap };
}

/* null when the card cannot be played. The fork has its own fixed rng and no recorder,
   so previewing never consumes a real draw or logs an action. */
export function previewPlay(game: Game, i: number): Readout | null {
  if (!game.canPlay(i).ok) return null;
  const fork = game.fork();
  fork.playCard(i);
  return readout(fork);
}
