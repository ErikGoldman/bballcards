import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../src/analytics/replay.ts';
import { playRecorded } from './helpers.ts';

test('every recorded game replays exactly from its seed and actions', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const { header, entries } = playRecorded(seed);
    assert.deepEqual(replay(header, entries), { ok: true }, 'seed ' + seed);
  }
});

test('entries are numbered in order and chain: each diff leads from the previous state', () => {
  const { entries, game } = playRecorded(7);
  entries.forEach((e, i) => assert.equal(e.seq, i));
  for (let i = 1; i < entries.length; i++) {
    const prev = entries[i - 1].state as unknown as Record<string, unknown>;
    for (const [path, [before]] of Object.entries(entries[i].changes)) {
      const actual = path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | null)?.[k], prev);
      assert.deepEqual(actual, before, `entry ${i} path ${path}`);
    }
  }
  assert.deepEqual(entries.at(-1)!.state, game.state);
});

test('play entries record the hand the player chose from', () => {
  const { entries } = playRecorded(11);
  const plays = entries.filter(e => e.action.type === 'play');
  assert.ok(plays.length > 0);
  for (const e of plays) {
    if (e.action.type !== 'play') continue;
    const option = e.decision!.hand[e.action.index];
    assert.equal(option.card, e.action.card);
    assert.equal(option.playable, true);
  }
});

test('replay reports where a log diverges', () => {
  const { header, entries } = playRecorded(3);
  const tampered = structuredClone(entries);
  tampered[4].state.score += 1;
  assert.deepEqual(replay(header, tampered), { ok: false, seq: 4, reason: 'state differs' });
});
