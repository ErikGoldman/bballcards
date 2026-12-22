/* A look-ahead bot. It scores every line by the chance of winning the game, not by points, so it weighs
   staying a beat against shooting now, knows what the score requires, and accounts for Due.

   How: win chances are worked out backwards. With the chances after this possession known, a shot is
   worth p * (chance after a make) + (1 - p) * (chance after a miss), and ending the beat is worth the
   average, over sampled looks and hands, of the best line from where the next beat would start.

   What keeps it short of optimal:
   - Between beats it remembers only zone, Space, off-balance and lift, not which cards are left in the deck.
   - Inside a sampled beat it sees what a draw card would draw before choosing to play it, which
     flatters the estimates a little. The real decision does not: see chooseAction.
   - Estimates are averages over SAMPLES sampled beats, Due is rounded to DUE_STEP, and large amounts
     of carried Space are rounded down (rememberedSpace).

   The win chances are worked out once per run, on first use, which takes minutes; after that each
   decision is quick. */
import { createGame, type Game, type GameState } from '../src/engine/game.ts';
import { T, ZORDER, type CardId, type Zone } from '../src/engine/rules.ts';
import { mulberry32 } from '../src/engine/rng.ts';

export type Action = { type: 'play'; index: number } | { type: 'shoot' } | { type: 'endBeat' };

const SAMPLES = +(process.env.SOLVER_SAMPLES ?? '') || 40;
/* Shuffles of the unseen draw pile averaged over for a real decision. */
const DEALS = +(process.env.SOLVER_DEALS ?? '') || 8;
const DUE_STEP = 10, DUE_MAX = 30, MAX_PLAYS_PER_BEAT = 8;
/* Carried Space is remembered exactly while each point still changes the shot, then coarsely: past the
   ceiling it only matters as a buffer against Pressure. Rounded down, so never in the bot's favour. */
const rememberedSpace = (space: number) => space <= 16 ? space : Math.min(20, space - space % 2);

/* The game-level situation a possession is played in. */
interface Stakes { toGo: number; possLeft: number; due: number }
/* What carries from one beat to the next. */
interface Carry { zone: Zone; space: number; offBalance: boolean; lift: number }

const roundDue = (due: number) => Math.min(DUE_MAX, Math.round(due / DUE_STEP) * DUE_STEP);
const bestShotPoints = () => Math.max(...ZORDER.map(zone => T.pts[zone]));
const stakesOf = (S: GameState): Stakes => ({ toGo: S.target - S.score, possLeft: S.possLeft, due: roundDue(S.due) });

const winChanceMemo = new Map<string, number>();
const nextBeatMemo = new Map<string, number>();

/* Chance of winning the game from the start of a possession. */
function winChance(toGo: number, possLeft: number, due: number): number {
  if (toGo <= 0) return 1;
  if (toGo > possLeft * bestShotPoints()) return 0;
  const stakes: Stakes = { toGo, possLeft, due: roundDue(due) }, key = toGo + '|' + possLeft + '|' + stakes.due;
  let chance = winChanceMemo.get(key);
  if (chance === undefined) {
    chance = averageOverSampledBeats(1, { zone: 'Arc', space: 0, offBalance: false, lift: 0 }, stakes);
    winChanceMemo.set(key, chance);
  }
  return chance;
}

/* Chance of winning from the start of `beat`, before its look and hand are known. */
function nextBeatChance(beat: number, carry: Carry, stakes: Stakes): number {
  const space = rememberedSpace(carry.space);
  const key = beat + '|' + carry.zone + '|' + space + '|' + carry.offBalance + '|' + carry.lift + '|' + stakes.toGo + '|' + stakes.possLeft + '|' + stakes.due;
  let chance = nextBeatMemo.get(key);
  if (chance === undefined) {
    chance = averageOverSampledBeats(beat, { ...carry, space }, stakes);
    nextBeatMemo.set(key, chance);
  }
  return chance;
}

/* Every position is judged on the same sampled looks and hands, so two nearby positions differ by what
   they are, not by which samples they happened to get. */
function averageOverSampledBeats(beat: number, carry: Carry, stakes: Stakes): number {
  let sum = 0;
  for (let sample = 0; sample < SAMPLES; sample++) sum += bestLineChance(sampledBeatStart(beat * 100003 + sample, beat, carry, stakes), stakes);
  return sum / SAMPLES;
}

/* A fresh game's first beat supplies a random look and hand; the rest of the position is overwritten. */
function sampledBeatStart(seed: number, beat: number, carry: Carry, stakes: Stakes): Game {
  const rng = mulberry32(seed), fresh = createGame(rng);
  fresh.start();
  const S = fresh.state;
  return createGame(rng, { ...S, score: S.target - stakes.toGo, possLeft: stakes.possLeft, due: stakes.due, p: { ...S.p!, beat, ...carry } });
}

function shootChance(G: Game, stakes: Stakes): number {
  const f = G.forecast(), after = stakes.possLeft - 1;
  if (f.steal) return winChance(stakes.toGo, after, stakes.due);
  const make = f.pct / 100;
  return make * winChance(stakes.toGo - f.pts, after, 0) + (1 - make) * winChance(stakes.toGo, after, stakes.due + Math.round(f.pct * T.dueShare));
}

function endBeatChance(G: Game, stakes: Stakes): number {
  const p = G.state.p!, f = G.forecast();
  if (p.beat >= T.beats) return -Infinity;
  if (f.steal) return winChance(stakes.toGo, stakes.possLeft - 1, stakes.due);
  return nextBeatChance(p.beat + 1, { zone: p.zone, space: f.space, offBalance: p.offBalance, lift: p.lift }, stakes);
}

function distinctPlayableCards(G: Game): number[] {
  const hand = G.state.p!.hand, seen = new Set<CardId>(), indexes: number[] = [];
  hand.forEach((id, i) => { if (!seen.has(id) && G.canPlay(i).ok) { seen.add(id); indexes.push(i) } });
  return indexes;
}

function chanceAfterPlaying(G: Game, index: number, stakes: Stakes, plays: number): number {
  const next = G.fork();
  next.playCard(index);
  return bestLineChance(next, stakes, plays + 1);
}

/* The best this beat can lead to: shoot now, end the beat now, or play a card and ask again. */
function bestLineChance(G: Game, stakes: Stakes, plays = 0): number {
  let best = Math.max(shootChance(G, stakes), endBeatChance(G, stakes));
  if (plays < MAX_PLAYS_PER_BEAT) for (const i of distinctPlayableCards(G)) best = Math.max(best, chanceAfterPlaying(G, i, stakes, plays));
  return best;
}

function shuffled<X>(items: readonly X[], rng: () => number): X[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a;
}

/* The same position with the draw pile in an order the bot has not seen. */
function withUnseenDrawPile(G: Game, seed: number): Game {
  const rng = mulberry32(seed);
  return createGame(rng, { ...G.state, draw: shuffled(G.state.draw, rng) });
}

/* The bot may not look at the real deck order, so a line that draws cards is valued as its average over
   several shuffles of the draw pile. Lines that draw nothing come out the same in every shuffle. */
export function chooseAction(G: Game): Action {
  const stakes = stakesOf(G.state), hand = G.state.p!.hand;
  const options: { action: Action; chance: number }[] = [{ action: { type: 'shoot' }, chance: shootChance(G, stakes) }];
  if (G.state.p!.beat < T.beats) options.push({ action: { type: 'endBeat' }, chance: endBeatChance(G, stakes) });
  for (const index of distinctPlayableCards(G)) {
    let sum = 0;
    for (let deal = 0; deal < DEALS; deal++) {
      const dealt = withUnseenDrawPile(G, hand.length * 7919 + deal);
      sum += chanceAfterPlaying(dealt, index, stakes, 0);
    }
    options.push({ action: { type: 'play', index }, chance: sum / DEALS });
  }
  return options.reduce((best, option) => option.chance > best.chance + 1e-9 ? option : best).action;
}

/* The bot's own estimate of the win rate from the opening tip, for comparison with what it achieves. */
export const estimatedWinRate = () => winChance(T.target, T.poss, 0);
