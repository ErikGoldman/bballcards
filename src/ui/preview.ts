/* Live previews: what a card, End beat or Shoot would do right now. No DOM, so node code can test it.
   Previews must never reveal what the player cannot know: a fork keeps the real deck order, so only the
   number of cards drawn may leave this file, never the cards, and nothing here plays into the next beat. */
import type { Game, Possession, Snap } from '../engine/game.ts';
import { CARDS, T, type CardId, type Side, type Zone } from '../engine/rules.ts';
import { signed } from './text.ts';

/* The numbers a card can move, as the player sees them. */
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
  /* the shot's ceiling, and the part of it a lift added */
  cap: number;
  lift: number;
  /* points on the shot from earlier misses, and off it from Close Out */
  due: number;
  close: number;
}

/* One thing that would happen. text is a short plain-text label, such as "+5 Space". */
export type Change =
  | { kind: 'space' | 'pressure' | 'draw' | 'energy' | 'max' | 'shot'; amount: number; text: string }
  | { kind: 'offBalance'; knocked: boolean; text: string }
  | { kind: 'move'; to: Zone; text: string }
  | { kind: 'steal'; text: string };

/* What a card, End beat or Shoot would do. */
export interface Preview {
  after: Readout;
  /* where both players would stand, apart from any change in Space: its number says that better, and figures a step apart only overlap */
  pose: Snap;
  changes: Change[];
}

export interface CardPreview extends Preview {
  /* parts of the card that would do nothing, or less than they say; the card is still playable */
  warnings: string[];
}

/* null between possessions, when there is nothing to play */
export const possessionInPlay = (game: Game): Possession | null => game.state.phase === 'play' ? game.state.p : null;

export function readout(game: Game): Readout {
  const p = game.state.p;
  if (!p) throw new Error('No possession in progress');
  const f = game.forecast();
  return { energy: p.energy, space: p.space, kept: f.steal ? 0 : f.space, pressLeft: game.pressLeft(), zone: p.zone, offBalance: p.offBalance, side: p.side, pct: f.pct, cap: f.cap, lift: p.lift, due: f.due, close: game.closeOn() ? T.close : 0 };
}

const ZONE_PHRASE: Record<Zone, string> = { Arc: 'to the Arc', Mid: 'to Mid', Paint: 'to the Paint' };

function changesBetween(now: Readout, after: Readout, drawn: number): Change[] {
  const changes: Change[] = [];
  const numeric = (kind: 'space' | 'pressure' | 'draw' | 'energy' | 'max' | 'shot', amount: number, text: string) => { if (amount) changes.push({ kind, amount, text }) };
  const space = after.space - now.space, pressure = after.pressLeft - now.pressLeft, energy = after.energy - now.energy;
  numeric('space', space, signed(space) + ' Space');
  numeric('pressure', pressure, signed(pressure) + ' Pressure');
  if (after.offBalance !== now.offBalance) changes.push({ kind: 'offBalance', knocked: after.offBalance, text: after.offBalance ? 'Off-balance' : 'Off-balance removed' });
  if (after.zone !== now.zone) changes.push({ kind: 'move', to: after.zone, text: 'Move ' + ZONE_PHRASE[after.zone] });
  numeric('draw', drawn, 'Draw ' + drawn);
  numeric('energy', energy, signed(energy) + ' Energy');
  numeric('max', after.cap - now.cap, signed(after.cap - now.cap) + '% max');
  numeric('shot', after.pct - now.pct, signed(after.pct - now.pct) + '% shot');
  return changes;
}

function warningsFor(game: Game, id: CardId, now: Readout, after: Readout): string[] {
  const card = CARDS[id], effect = game.effectOf(id), warnings: string[] = [];
  if (card.doubles && !effect.gain && !effect.lost) warnings.push('No Space made this phase to double');
  if (card.offBalance && now.offBalance) warnings.push('The defender is already off-balance');
  if (card.clears && !effect.relief) warnings.push('No Pressure to clear');
  if (card.lift && after.zone === now.zone && after.cap === now.cap) warnings.push('Your maximum here is already raised');
  return warnings;
}

/* Off-balance either way is the same status, so a change of side is left out too. */
const poseAfter = (now: Snap, after: Snap): Snap => ({ ...after, space: now.space, offBalance: after.offBalance && (now.offBalance ?? after.offBalance) });

/* null when the card cannot be played, or there is no such card. The fork has its own fixed rng and no recorder,
   so previewing never consumes a real draw or logs an action. */
export function previewCard(game: Game, i: number): CardPreview | null {
  if (!game.canPlay(i).ok) return null;
  const hand = game.state.p!.hand, fork = game.fork();
  fork.playCard(i);
  const now = readout(game), after = readout(fork);
  const drawn = fork.state.p!.hand.length - (hand.length - 1);
  return { after, pose: poseAfter(game.snap()!, fork.snap()!), changes: changesBetween(now, after, drawn), warnings: warningsFor(game, hand[i], now, after) };
}

/* The Pressure settling. Read from the forecast, since ending the beat on a fork would make up a look and a hand. */
function previewSettling(game: Game): Preview {
  const f = game.forecast(), pose = game.snap()!, after = { ...readout(game), space: f.space };
  if (f.steal) return { after, pose, changes: [{ kind: 'steal', text: 'The defender steals the ball' }] };
  return { after, pose, changes: f.lose ? [{ kind: 'space', amount: -f.lose, text: signed(-f.lose) + ' Space' }] : [] };
}

/* null on the last beat, which cannot be ended, and between possessions */
export function previewEndBeat(game: Game): Preview | null {
  const p = possessionInPlay(game);
  return p && p.beat < T.beats ? previewSettling(game) : null;
}

/* Shooting settles the beat first. The chance itself is the forecast's pct, which already counts that. */
export function previewShoot(game: Game): Preview | null {
  return possessionInPlay(game) ? previewSettling(game) : null;
}
