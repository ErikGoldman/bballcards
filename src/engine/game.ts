/* Pure game rules: banked Space, a Pressure target and a threat each beat, position. No DOM, no THREE. */
import type { DistributiveOmit } from '../types.ts';
import { T, LOOKS, CARDS, DECK, ZORDER, type CardId, type LookId, type Side, type Zone } from './rules.ts';

export type Rng = () => number;

export interface Look {
  id: LookId;
  name: string;
  rule: string;
  press: number;
}

export interface Possession {
  beat: number;
  energy: number;
  space: number;
  /* Space gained this beat, which Hesitation doubles */
  made: number;
  /* Space still to be swallowed by Sag Off this beat */
  absorb: number;
  /* Pressure cleared this beat */
  guard: number;
  played: number;
  /* points a card has added to the ceiling of the zone you are in; it carries between beats and is gone when you move */
  lift: number;
  zone: Zone;
  offBalance: boolean;
  /* the way he tips, or last tipped */
  side: Side;
  hand: CardId[];
  /* Only meaningful once beat >= 1; see startPoss. */
  look: Look;
}

/* due: the bonus banked for the next shot once this possession is over */
interface SummaryBase { score: number; target: number; possLeft: number; due: number }
export type PossessionResult =
  | { kind: 'steal'; points: 0; made: false }
  | { kind: 'shot'; points: number; made: boolean; pct: number; space: number; pts: number; zone: Zone; offBalance: boolean };
export type Summary = SummaryBase & PossessionResult;

export type Phase = 'intro' | 'play' | 'summary' | 'won' | 'lost';

export interface GameState {
  phase: Phase;
  score: number;
  target: number;
  possLeft: number;
  possNo: number;
  /* Percentage points added to the next shot and its ceiling. Grows with each miss, cleared by a make. */
  due: number;
  draw: CardId[];
  discard: CardId[];
  p: Possession | null;
  summary: Summary | null;
  log: string;
}

/* What the view needs to pose the figures. */
export interface Snap {
  zone: Zone;
  /* the way he tips, or null while he is balanced */
  offBalance: Side | null;
  space: number;
  contest: boolean;
}

interface EventBase { text: string; s: Snap | null }
export type GameEvent = EventBase & (
  | { t: 'poss' }
  | { t: 'beat' }
  | { t: 'card'; id: CardId }
  | { t: 'flip'; side: Side }
  | { t: 'move'; kind: 'in' | 'out' }
  | { t: 'freeze' }
  | { t: 'bite' }
  | { t: 'intent'; kind: 'reach' | 'bodyup'; res: 'turnover' | 'push' | 'ok' }
  | { t: 'shot'; made: boolean; pct: number; pts: number }
  | { t: 'end' }
);
type EventSpec = DistributiveOmit<GameEvent, keyof EventBase>;

export interface Effect {
  /* net change in Space */
  space: number;
  gain: number;
  /* Space swallowed by Sag Off */
  lost: number;
  /* Pressure removed */
  relief: number;
  cost: number;
  spend: number;
  /* 1 knocks him off-balance, -1 removes it */
  offBalance: -1 | 0 | 1;
  /* what this beat's look adds to the price, already counted in cost and spend: energy (Reach In) and Space (Body Up) */
  costUp: number;
  spendUp: number;
}

export interface Forecast {
  held: boolean;
  steal: boolean;
  space: number;
  lose: number;
  parts: [string, number][];
  due: number;
  cap: number;
  pct: number;
  /* Space he could take away without lowering the shot, because it sits above the ceiling */
  spare: number;
  pts: number;
  /* even a make from here loses the game: it would leave the target out of reach */
  futile: boolean;
}

/* byLook: the card is fine, this beat's look forbids it */
export type PlayCheck = { ok: true } | { ok: false; reason: string; byLook?: true };

export interface Game {
  readonly state: GameState;
  snap(): Snap | null;
  canPlay(i: number): PlayCheck;
  costOf(id: CardId): number;
  effectOf(id: CardId): Effect;
  pressLeft(): number;
  forecast(): Forecast;
  closeOn(): boolean;
  fork(): Game;
  start(): GameEvent[];
  playCard(i: number): GameEvent[];
  endBeat(): GameEvent[];
  shoot(): GameEvent[];
  next(): GameEvent[];
}

export function createGame(rng: Rng, saved?: GameState): Game {
  let S: GameState;
  let ev: GameEvent[] = [];
  const ri = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  function shuffle<X>(a: X[]): X[] {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t }
    return a;
  }
  function cur(): Possession {
    if (!S.p) throw new Error('No possession in progress');
    return S.p;
  }
  function snap(): Snap | null {
    const p = S.p; if (!p) return null;
    return { zone: p.zone, offBalance: p.offBalance ? p.side : null, space: p.space, contest: p.beat > 0 && p.look.press > p.guard };
  }
  function emit(spec: EventSpec, text = '') {
    ev.push({ ...spec, text, s: snap() } as GameEvent);
    if (text) S.log = text;
  }
  function newGame() {
    S = { phase: 'intro', score: 0, target: T.target, possLeft: T.poss, possNo: -1, due: 0, draw: shuffle(DECK.slice()), discard: [], p: null, summary: null, log: '' };
  }
  function rollLook(): Look {
    let tot = 0; LOOKS.forEach(x => tot += x.w); let r = rng() * tot, it = LOOKS[0];
    for (const x of LOOKS) { r -= x.w; if (r < 0) { it = x; break } }
    return { id: it.id, name: it.name, rule: it.rule, press: it.press ? Math.max(1, it.press + ri(-1, 1)) : 0 };
  }
  function drawN(n: number) {
    const p = cur(); let k = 0;
    for (let i = 0; i < n; i++) {
      if (!S.draw.length) { if (!S.discard.length) break; S.draw = shuffle(S.discard); S.discard = [] }
      p.hand.push(S.draw.pop()!); k++;
    }
    return k;
  }
  /* The first look is rolled here, before the 'poss' event, so rng order matches startBeat's.
     Until startBeat bumps beat to 1 the look is not in play, which snap() respects. */
  function startPoss() {
    S.possNo++; S.phase = 'play'; S.summary = null; S.log = '';
    const look = rollLook();
    S.p = { beat: 0, energy: 0, space: 0, made: 0, absorb: 0, guard: 0, played: 0, lift: 0, zone: 'Arc', offBalance: false, side: 'Left', hand: [], look };
    emit({ t: 'poss' }); startBeat(look);
  }
  function startBeat(look = rollLook()) {
    const p = cur(); p.beat++; p.energy = T.energy; p.guard = 0; p.played = 0; p.made = 0; p.look = look; p.absorb = look.id === 'sag' ? 3 : 0;
    drawN(T.draw - (look.id === 'trap' ? 1 : 0));
    emit({ t: 'beat' });
  }
  const pressLeft = () => Math.max(0, cur().look.press - cur().guard);
  const reachInTax = (id: CardId) => CARDS[id].dribble && cur().look.id === 'reach' ? 1 : 0;
  const bodyUpTax = (id: CardId) => CARDS[id].spend && cur().look.id === 'body' ? 2 : 0;
  function costOf(id: CardId) {
    if (id === 'sizeup' && cur().played === 0) return 0;
    return CARDS[id].cost + reachInTax(id);
  }
  function spendOf(id: CardId) {
    const c = CARDS[id]; if (!c.spend) return 0;
    return (cur().offBalance ? 0 : c.spend) + bodyUpTax(id);
  }
  /* what the card would do right now: change in Space, Pressure removed */
  function effectOf(id: CardId): Effect {
    const p = cur(), rem = pressLeft(), c = CARDS[id]; let gain = c.doubles ? p.made : 0, dg = 0, offBalance: Effect['offBalance'] = c.offBalance ? 1 : 0;
    switch (id) {
      case 'crossover': gain = p.played === 0 ? 5 : 3; break;
      case 'stepback': gain = 5; break;
      case 'drive': if (p.offBalance) offBalance = -1; break;
      case 'snatch': gain = 7; offBalance = -1; break;
      case 'spin': if (p.offBalance) { dg = rem; offBalance = -1 } else dg = Math.min(2, rem); break;
      case 'backout': dg = Math.min(6, rem); break;
      case 'protect': dg = Math.min(5, rem); break;
    }
    const lost = Math.min(p.absorb, gain);
    return { space: gain - lost - spendOf(id), gain: gain - lost, lost, relief: dg, cost: costOf(id), spend: spendOf(id), offBalance, costUp: reachInTax(id), spendUp: bodyUpTax(id) };
  }
  function driveNeeds(id: CardId) {
    const tax = bodyUpTax(id);
    if (cur().offBalance) return 'Needs ' + tax + ' Space';
    return 'Needs ' + spendOf(id) + ' Space' + (tax ? ', or ' + tax + ' and off-balance' : ' or off-balance');
  }
  function canPlay(i: number): PlayCheck {
    const p = S.p; if (S.phase !== 'play' || !p) return { ok: false, reason: 'Not now' };
    const id = p.hand[i]; const c = id === undefined ? undefined : CARDS[id];
    if (id === undefined || !c) return { ok: false, reason: 'No card' };
    if (costOf(id) > p.energy) return { ok: false, reason: 'Not enough energy' };
    if (c.use && !p.offBalance) return { ok: false, reason: 'Needs off-balance' };
    if (c.needsHeat && pressLeft() <= p.space) return { ok: false, reason: 'Needs Pressure higher than your Space' };
    if (c.move === 'in' && p.look.id === 'wall') return { ok: false, reason: 'Blocked by Wall Up', byLook: true };
    if (c.spend && p.space < spendOf(id)) return { ok: false, reason: driveNeeds(id) };
    if (c.move === 'in' && p.zone === 'Paint') return { ok: false, reason: 'Already in the Paint' };
    if (c.move === 'out' && p.zone === 'Arc') return { ok: false, reason: 'Already at the Arc' };
    return { ok: true };
  }
  function playCard(i: number) {
    if (!canPlay(i).ok) return;
    const p = cur(), id = p.hand[i], c = CARDS[id], e = effectOf(id);
    p.hand.splice(i, 1); S.discard.push(id); p.energy -= e.cost; p.space += e.space; p.made += e.gain; p.absorb -= e.lost; p.guard += e.relief; p.played++;
    const wasOffBalance = p.offBalance; if (e.offBalance) p.offBalance = e.offBalance > 0;
    const bits: string[] = [];
    if (e.gain) bits.push('+' + e.gain + ' Space');
    if (e.lost) bits.push(e.lost + ' lost to Sag Off');
    if (e.spend) bits.push('-' + e.spend + ' Space');
    if (e.relief) bits.push('-' + e.relief + ' Pressure');
    if (e.offBalance > 0 && !wasOffBalance) bits.push('defender off-balance');
    if (e.offBalance < 0) bits.push('off-balance removed');
    if (c.lift) bits.push('maximum +' + c.lift + '%');
    if (c.draw) { const k = drawN(c.draw); bits.push('Draw ' + k) }
    emit({ t: 'card', id }, c.name + (bits.length ? ': ' + bits.join(', ') : '') + '.');
    if (e.offBalance > 0) { p.side = p.side === 'Right' ? 'Left' : 'Right'; emit({ t: 'flip', side: p.side }) }
    if (c.move) {
      const zi = ZORDER.indexOf(p.zone), ni = clamp(zi + (c.move === 'in' ? -1 : 1), 0, 2);
      /* A lift belongs to the spot it was earned in. Carried along, two Stepbacks made a 90% three and Stepback then Drive a sure two. */
      if (ni !== zi) { p.zone = ZORDER[ni]; p.lift = 0; emit({ t: 'move', kind: c.move }, 'To the ' + p.zone + ': a make is worth ' + T.pts[p.zone] + '.') }
    }
    if (c.lift) p.lift = c.lift;
    if (c.freeze) emit({ t: 'freeze' });
    if (id === 'pump') emit({ t: 'bite' });
  }
  const closeOn = () => cur().look.id === 'close' && cur().zone !== 'Paint';
  const capOf = (zone: Zone) => Math.min(100, T.cap[zone] + cur().lift + S.due);
  const uncappedPctOf = (zone: Zone, space: number, close: boolean) =>
    T.base[zone] + T.per * space + (cur().offBalance ? T.offBalance : 0) - (close ? T.close : 0) + S.due;
  const pctOf = (zone: Zone, space: number, close: boolean) => clamp(uncappedPctOf(zone, space, close), 5, capOf(zone));
  const spareSpace = (zone: Zone, space: number, close: boolean) =>
    clamp(Math.floor((uncappedPctOf(zone, space, close) - capOf(zone)) / T.per), 0, space);
  /* what happens if the beat settles now; Close Out is included */
  function forecast(): Forecast {
    const p = cur(), held = p.guard >= p.look.press;
    const steal = !held && p.space === 0, space = held ? p.space : Math.floor(p.space / 2);
    const parts: [string, number][] = [[p.zone, T.base[p.zone]], ['Space', T.per * space]];
    if (p.offBalance) parts.push(['Off-balance', T.offBalance]);
    if (closeOn()) parts.push(['Close Out', -T.close]);
    if (S.due) parts.push(['Due', S.due]);
    return { held, steal, space, lose: p.space - space, parts, due: S.due, cap: capOf(p.zone), pct: steal ? 0 : pctOf(p.zone, space, closeOn()), spare: spareSpace(p.zone, space, closeOn()), pts: T.pts[p.zone], futile: outOfReach(S.score + T.pts[p.zone], S.possLeft - 1) };
  }
  /* settles his Pressure; true means he stole the ball */
  function resolveBeat() {
    const p = cur(), f = forecast();
    if (!p.look.press) return false;
    if (f.steal) { emit({ t: 'intent', kind: 'reach', res: 'turnover' }, 'Stolen! You did not clear the Pressure and had no Space to give up.'); return true }
    if (!f.held) { p.space = f.space; emit({ t: 'intent', kind: 'bodyup', res: 'push' }, 'The Pressure gets to you: you lose ' + f.lose + ' Space.') }
    else emit({ t: 'intent', kind: 'reach', res: 'ok' }, 'You cleared the Pressure.');
    return false;
  }
  const dueFromMiss = (pct: number) => Math.round(pct * T.dueShare);
  const bestShotPoints = () => Math.max(...ZORDER.map(zone => T.pts[zone]));
  /* Also true once possessions run out short of the target, so this is the only way to lose. */
  const outOfReach = (score: number, possLeft: number) => score + possLeft * bestShotPoints() < S.target;
  function endPoss(m: PossessionResult) {
    const p = cur(); S.discard.push(...p.hand); p.hand = [];
    S.score += m.points; S.possLeft--;
    S.summary = { score: S.score, target: S.target, possLeft: S.possLeft, due: S.due, ...m };
    S.phase = S.score >= S.target ? 'won' : outOfReach(S.score, S.possLeft) ? 'lost' : 'summary'; emit({ t: 'end' });
  }
  const STEAL: PossessionResult = { kind: 'steal', points: 0, made: false };
  function endBeat() {
    if (S.phase !== 'play') return; const p = cur(); if (p.beat >= T.beats) return;
    if (resolveBeat()) { endPoss(STEAL); return }
    S.discard.push(...p.hand); p.hand = []; startBeat();
  }
  function shoot() {
    if (S.phase !== 'play') return; const p = cur();
    if (resolveBeat()) { endPoss(STEAL); return }
    const pts = T.pts[p.zone], pct = pctOf(p.zone, p.space, closeOn()), made = rng() * 100 < pct;
    S.due = made ? 0 : S.due + dueFromMiss(pct);
    emit({ t: 'shot', made, pct, pts }, made ? 'Bucket! +' + pts + '.' : 'Off the rim. You are due: +' + S.due + '% on your next shot.');
    endPoss({ kind: 'shot', points: made ? pts : 0, made, pct, space: p.space, pts, zone: p.zone, offBalance: p.offBalance });
  }
  const run = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A): GameEvent[] => { ev = []; fn(...a); return ev.slice() };
  if (saved) S = structuredClone(saved); else newGame();
  return {
    get state() { return S },
    snap, canPlay, costOf, effectOf, pressLeft, forecast, closeOn,
    fork: () => createGame(() => 0.5, S),
    start: run(() => { if (S.phase === 'intro') startPoss() }),
    playCard: run(playCard), endBeat: run(endBeat), shoot: run(shoot),
    next: run(() => { if (S.phase === 'summary') startPoss() }),
  };
}
