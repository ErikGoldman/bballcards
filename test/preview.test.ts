import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, type Possession } from '../src/engine/game.ts';
import { CARDS, DECK, LOOKS, T, type CardId, type LookId } from '../src/engine/rules.ts';
import { mulberry32 } from '../src/engine/rng.ts';
import { LOG_SCHEMA, type GameHeader, type LogEntry } from '../src/analytics/log.ts';
import { recordGame } from '../src/analytics/recorder.ts';
import { previewCard, previewEndBeat, previewShoot, readout } from '../src/ui/preview.ts';

const header: GameHeader = { schema: LOG_SCHEMA, gameId: 'g', sessionId: 's', clientId: 'c', build: 'test', seed: 5, startedAt: new Date(0).toISOString() };

function recorded(seed: number) {
  const entries: LogEntry[] = [];
  const game = recordGame(createGame(mulberry32(seed)), header, (_h, e) => entries.push(e), () => 0);
  return { game, entries };
}

test('previewing every card changes nothing, logs nothing and leaves the rng where it was', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const previewed = recorded(seed), plain = recorded(seed);
    previewed.game.start(); plain.game.start();
    const before = structuredClone(previewed.game.state), logged = previewed.entries.length;
    previewed.game.state.p!.hand.forEach((_, i) => previewCard(previewed.game, i));
    previewEndBeat(previewed.game); previewShoot(previewed.game);
    assert.deepEqual(previewed.game.state, before, 'seed ' + seed);
    assert.equal(previewed.entries.length, logged, 'seed ' + seed);
    /* the next look and draws come from the rng, so twins only stay equal if the preview did not consume it */
    previewed.game.endBeat(); plain.game.endBeat();
    assert.deepEqual(previewed.game.state, plain.game.state, 'seed ' + seed);
  }
});

test('a preview matches what playing the card does', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { game } = recorded(seed);
    game.start();
    const i = game.state.p!.hand.findIndex((_, k) => game.canPlay(k).ok);
    if (i < 0) continue;
    const predicted = previewCard(game, i);
    game.playCard(i);
    assert.deepEqual(predicted?.after, readout(game), 'seed ' + seed);
  }
});

test('a preview moves the players only for a new zone or a change of balance', () => {
  const at = (id: CardId, p: Partial<Possession>) => previewCard(holding(id, { ...p, space: 4 }), 0)!.pose;
  assert.deepEqual(at('crossover', { offBalance: true, side: 'Left' }), holding('crossover', { offBalance: true, side: 'Left' }).snap(), 'more Space and another tip to the side');
  assert.equal(at('crossover', {}).offBalance, 'Right');
  assert.equal(at('snatch', { offBalance: true }).offBalance, null);
  assert.equal(at('drive', {}).zone, 'Paint');
  assert.equal(at('drive', {}).space, 4);
});

test('unplayable cards have no preview', () => {
  const { game } = recorded(2);
  game.start();
  game.state.p!.hand.forEach((_, i) => { if (!game.canPlay(i).ok) assert.equal(previewCard(game, i), null) });
});

/* A possession in the middle of a beat, holding just this card, with unremarkable everything else unless told. */
function holding(id: CardId, p: Partial<Possession> = {}, lookId: LookId = 'trap') {
  const { id: look, name, rule, press } = LOOKS.find(l => l.id === lookId)!;
  const base = createGame(mulberry32(1)); base.start();
  return createGame(() => 0, { ...base.state, draw: ['protect', 'pump', 'spin'], discard: [], p: {
    beat: 1, energy: 3, space: 4, made: 4, absorb: 0, guard: 0, played: 1, lift: 0, zone: 'Mid', offBalance: false, side: 'Left',
    hand: [id], look: { id: look, name, rule, press }, ...p } });
}
const texts = (id: CardId, p?: Partial<Possession>, look?: LookId) => previewCard(holding(id, p, look), 0)!.changes.map(c => c.text);
const warnings = (id: CardId, p?: Partial<Possession>, look?: LookId) => previewCard(holding(id, p, look), 0)!.warnings;

/* At Mid with 4 Space and 4 Pressure the beat would settle to 2 Space, a 45% shot. */
const EXPECTED: Record<CardId, string[]> = {
  crossover: ['+3 Space', 'Off-balance', '-1 Energy', '+20% shot'],
  inout: ['Off-balance', 'Draw 1', '-1 Energy', '+15% shot'],
  hesi: ['+4 Space', '-1 Energy', '+10% shot'],
  drive: ['-3 Space', 'Move to the Paint', '+10% max', '+10% shot'],
  snatch: ['+7 Space', 'Off-balance removed', '-1 Energy'],
  spin: ['-2 Pressure', '-2 Energy'],
  stepback: ['+5 Space', 'Move to the Arc', '-1 Energy', '-10% max', '-20% shot'],
  backout: ['-4 Pressure', 'Move to the Arc', '-1 Energy', '-25% max', '-20% shot'],
  protect: ['-4 Pressure', '-1 Energy', '+10% shot'],
  pump: ['Off-balance', '+15% shot'],
  setshot: ['-2 Energy', '+15% max'],
  sizeup: ['Draw 2', '-1 Energy'],
};
const SETUP: Partial<Record<CardId, Partial<Possession>>> = { snatch: { offBalance: true }, pump: { space: 2 } };

test('a preview lists everything each card would do', () => {
  for (const id of Object.keys(CARDS) as CardId[]) assert.deepEqual(texts(id, SETUP[id]), EXPECTED[id], id);
});

test('a preview warns about the parts of a card that would do nothing', () => {
  assert.deepEqual(warnings('hesi', { made: 0 }), ['No Space made this phase to double']);
  assert.deepEqual(warnings('crossover', { offBalance: true }), ['The defender is already off-balance']);
  for (const id of ['protect', 'backout', 'spin'] as const) assert.deepEqual(warnings(id, { guard: 9 }), ['No Pressure to clear'], id);
  assert.deepEqual(warnings('setshot', { lift: 15 }), ['Your maximum here is already raised']);
  for (const id of Object.keys(CARDS) as CardId[]) assert.deepEqual(warnings(id, SETUP[id]), [], id + ' has something to do');
});

test('no preview depends on which cards would be drawn or on the look to come', () => {
  for (const id of DECK) {
    const game = holding(id, SETUP[id]), reordered = createGame(() => 0.9, { ...game.state, draw: [...game.state.draw].reverse() });
    assert.deepEqual(previewCard(game, 0), previewCard(reordered, 0), id);
    assert.deepEqual(previewEndBeat(game), previewEndBeat(reordered), id);
    assert.deepEqual(previewShoot(game), previewShoot(reordered), id);
  }
});

test('ending the beat and shooting preview what his Pressure would do', () => {
  for (const preview of [previewEndBeat, previewShoot]) {
    assert.deepEqual(preview(holding('drive', { space: 5 }))!.changes.map(c => c.text), ['-3 Space']);
    const now = readout(holding('drive', { space: 5 }));
    assert.deepEqual(preview(holding('drive', { space: 5 }))!.after, { ...now, space: 2 }, 'only the Space he takes changes: the shot already counts it');
    assert.deepEqual(preview(holding('drive', { space: 0 }))!.changes.map(c => c.kind), ['steal']);
    assert.deepEqual(preview(holding('drive', { guard: 9 }))!.changes, []);
  }
  assert.equal(previewEndBeat(holding('drive', { beat: T.beats })), null);
  assert.ok(previewShoot(holding('drive', { beat: T.beats })));
});

test('Drive says everything it could be paid with', () => {
  const reason = (p: Partial<Possession>, look?: LookId) => { const check = holding('drive', { space: 1, ...p }, look).canPlay(0); return check.ok ? '' : check.reason };
  assert.equal(reason({}), 'Needs 3 Space or off-balance');
  assert.equal(reason({}, 'body'), 'Needs 5 Space, or 2 and off-balance');
  assert.equal(reason({ offBalance: true }, 'body'), 'Needs 2 Space');
  assert.equal(reason({ offBalance: true }), '');
});
