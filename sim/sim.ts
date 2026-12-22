/* Balance and robustness check. node sim/sim.ts [runs] [target] [poss]; SHOOT_AT env sets the simple bots' shot threshold.
   TUNE env overrides numbers in T for the run, by path: TUNE=cap.Arc=65,offBalance=5.
   WITHOUT env takes one copy of each named card out of the starter deck: WITHOUT=setshot,drive.
   BOTS env picks which bots run (plan, patient, first, ahead), comma separated; the look-ahead bot is slow, so it is off by default. */
import { createGame, type Forecast, type Game, type GameState } from '../src/engine/game.ts';
import { CARDS, DECK, T, ZORDER, type CardId, type Zone } from '../src/engine/rules.ts';
import { mulberry32 } from '../src/engine/rng.ts';
import { chooseAction, estimatedWinRate, type Action } from './solver.ts';

const runs = +process.argv[2] || 600;
const shootAt = +(process.env.SHOOT_AT ?? '') || 170;
if (process.argv[3]) T.target = +process.argv[3];
if (process.argv[4]) T.poss = +process.argv[4];
if (process.env.TUNE) retune(process.env.TUNE);
if (process.env.WITHOUT) removeFromDeck(process.env.WITHOUT.split(','));

function removeFromDeck(ids: string[]) {
  /* the engine shuffles a copy of DECK for each game, so editing it here changes every game in the run */
  const deck = DECK as CardId[];
  for (const id of ids) {
    const at = deck.indexOf(id as CardId);
    if (at < 0) throw new Error('WITHOUT: no ' + id + ' left in the deck');
    deck.splice(at, 1);
  }
  console.log('deck without: ' + ids.join(', ') + ' (' + deck.length + ' cards)');
}

function retune(overrides: string) {
  for (const override of overrides.split(',')) {
    const [path, value] = override.split('='), keys = path.split('.'), last = keys.pop()!;
    const table = keys.reduce<unknown>((at, key) => (at as Record<string, unknown>)?.[key], T) as Record<string, unknown> | undefined;
    if (typeof table?.[last] !== 'number' || !Number.isFinite(+value)) throw new Error('TUNE: no number at T.' + path + ', or bad value: ' + override);
    table[last] = +value;
  }
  console.log('tuning overrides: ' + overrides);
}

type Mode = 'plan' | 'patient' | 'first' | 'ahead';
const MODE_NAMES: Record<Mode, string> = { plan: 'order-planning bot', patient: 'patient bot       ', first: 'left-to-right bot ', ahead: 'look-ahead bot    ' };
const modes = (process.env.BOTS ?? 'plan,first').split(',').filter((m): m is Mode => m in MODE_NAMES);
interface ZoneShots { shots: number; atCap: number }
interface Stats {
  poss: number;
  steals: number;
  shots: number;
  atCap: number;
  spaceSum: number;
  /* Space held at the shot beyond what reached the cap */
  spareSum: number;
  shotsOnBeat: number[];
  zone: Partial<Record<Zone, ZoneShots>>;
  plays: Partial<Record<CardId, number>>;
}
const newStats = (): Stats => ({ poss: 0, steals: 0, shots: 0, atCap: 0, spaceSum: 0, spareSum: 0, shotsOnBeat: Array(T.beats).fill(0), zone: {}, plays: {} });

/* f is the forecast just before the action that ended the possession: the engine shoots at exactly f.pct. */
function recordPossession(stats: Stats, stolen: boolean, f: Forecast, zone: Zone, beat: number) {
  stats.poss++;
  if (stolen) { stats.steals++; return }
  const z = stats.zone[zone] ??= { shots: 0, atCap: 0 }, atCap = f.pct >= f.cap;
  stats.shots++; z.shots++; stats.shotsOnBeat[beat - 1]++;
  if (atCap) { stats.atCap++; z.atCap++ }
  stats.spaceSum += f.space; stats.spareSum += f.spare;
}

function value(G: Game): number {
  const f = G.forecast(), p = G.state.p!; if (f.steal) return -300;
  const last = p.beat >= T.beats;
  const pct = last ? f.pct : Math.min(f.cap, f.pct + (G.closeOn() ? T.close : 0));
  return pct * f.pts + (last ? 0 : f.space * 2) + p.energy * 0.2;
}
/* 'plan' searches every order of plays this beat; 'first' plays whatever is playable left to right */
function search(G: Game, depth: number): { v: number; i: number } {
  let best = { v: value(G), i: -1 }; if (depth > 7) return best;
  const p = G.state.p!, seen = new Set<CardId>();
  for (let i = 0; i < p.hand.length; i++) {
    const id = p.hand[i]; if (seen.has(id) || !G.canPlay(i).ok) continue; seen.add(id);
    let v: number;
    if (CARDS[id].draw) v = value(G) + 4;
    else { const F = G.fork(); F.playCard(i); v = search(F, depth + 1).v }
    if (v > best.v + 1e-9) best = { v, i };
  }
  return best;
}
/* The simple bots play cards until they have none they want, then shoot by a fixed rule. */
function shootByThreshold(G: Game): Action {
  const p = G.state.p!, f = G.forecast();
  return p.beat >= T.beats || f.pct >= f.cap || f.pct * f.pts >= shootAt ? { type: 'shoot' } : { type: 'endBeat' };
}
const playOrShoot = (G: Game, index: number): Action => index >= 0 ? { type: 'play', index } : shootByThreshold(G);
/* One rule of thumb on top of the order-planning bot: always use every beat. It measures how much of the look-ahead bot's edge is that habit. */
const shootOnLastBeat = (G: Game): Action => G.state.p!.beat >= T.beats ? { type: 'shoot' } : { type: 'endBeat' };
const POLICIES: Record<Mode, (G: Game) => Action> = {
  plan: G => playOrShoot(G, search(G, 0).i),
  patient: G => { const index = search(G, 0).i; return index >= 0 ? { type: 'play', index } : shootOnLastBeat(G) },
  first: G => playOrShoot(G, G.state.p!.hand.findIndex((_, j) => G.canPlay(j).ok)),
  ahead: chooseAction,
};
function play(G: Game, mode: Mode, stats: Stats): GameState {
  for (let step = 0; step < 5000; step++) {
    const S = G.state; if (S.phase === 'won' || S.phase === 'lost') return S;
    if (S.phase === 'summary') { G.next(); continue }
    const p = S.p!;
    if (![p.space, p.guard, p.made, p.energy].every(Number.isFinite) || p.energy < 0 || p.space < 0 || p.absorb < 0) throw new Error('bad state ' + JSON.stringify(p));
    const action = POLICIES[mode](G);
    if (action.type === 'play') { const id = p.hand[action.index]; stats.plays[id] = (stats.plays[id] || 0) + 1; G.playCard(action.index); continue }
    const f = G.forecast(), zone = p.zone, beat = p.beat;
    if (action.type === 'shoot') G.shoot(); else G.endBeat();
    if (G.state.phase !== 'play') recordPossession(stats, G.state.summary!.kind === 'steal', f, zone, beat);
  }
  throw new Error('stuck');
}
const share = (n: number, of: number) => (n / Math.max(1, of) * 100).toFixed(1) + '%';
const mean = (sum: number, n: number) => (sum / Math.max(1, n)).toFixed(2);
function report(name: string, wins: number, points: number, stats: Stats) {
  const zones = ZORDER.filter(z => stats.zone[z]).map(z => [z, stats.zone[z]!] as const);
  console.log(name + ': win ' + share(wins, runs) + '  avg score ' + mean(points, runs) + '  avg Space at shot ' + mean(stats.spaceSum, stats.shots) + '  (target ' + T.target + ' in ' + T.poss + ')');
  console.log('   shots by zone ' + JSON.stringify(Object.fromEntries(zones.map(([z, n]) => [z, n.shots]))) + '  plays ' + JSON.stringify(stats.plays));
  console.log('   possessions ' + stats.poss + ': shot ' + share(stats.shots, stats.poss) + '  stolen ' + share(stats.steals, stats.poss));
  console.log('   shot came on beat: ' + stats.shotsOnBeat.map((n, i) => (i + 1) + ': ' + share(n, stats.shots)).join('  '));
  console.log('   shots at the cap: ' + share(stats.atCap, stats.shots) + ' overall  ' + zones.map(([z, n]) => z + ' ' + share(n.atCap, n.shots)).join('  '));
  console.log('   wasted Space (held at the shot beyond what reached the cap, ' + T.per + '% each): avg ' + mean(stats.spareSum, stats.shots) + ' per shot, ' + mean(stats.spareSum, stats.atCap) + ' per capped shot');
}
for (const mode of modes) {
  let w = 0, pts = 0; const stats = newStats();
  for (let r = 0; r < runs; r++) { const G = createGame(mulberry32(1234 + r)); G.start(); const S = play(G, mode, stats); if (S.phase === 'won') w++; pts += S.score }
  report(MODE_NAMES[mode], w, pts, stats);
  if (mode === 'ahead') console.log('   its own estimate of its win rate: ' + (estimatedWinRate() * 100).toFixed(1) + '%');
}
