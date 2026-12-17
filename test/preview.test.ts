import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/engine/game.ts';
import { mulberry32 } from '../src/engine/rng.ts';
import { LOG_SCHEMA, type GameHeader, type LogEntry } from '../src/analytics/log.ts';
import { recordGame } from '../src/analytics/recorder.ts';
import { previewPlay, readout } from '../src/ui/preview.ts';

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
    previewed.game.state.p!.hand.forEach((_, i) => previewPlay(previewed.game, i));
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
    const predicted = previewPlay(game, i);
    game.playCard(i);
    assert.deepEqual(predicted, readout(game), 'seed ' + seed);
  }
});

test('unplayable cards have no preview', () => {
  const { game } = recorded(2);
  game.start();
  game.state.p!.hand.forEach((_, i) => { if (!game.canPlay(i).ok) assert.equal(previewPlay(game, i), null) });
});
