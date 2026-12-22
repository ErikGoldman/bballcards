import test from 'node:test';
import assert from 'node:assert/strict';
import { fanOut } from '../src/ui/fan.ts';
import { placesBefore } from '../src/ui/handChange.ts';
import type { CardId } from '../src/engine/rules.ts';

const held = (deal: string, plays: number, ...ids: CardId[]) => ({ deal, plays, ids });

test('playing a card keeps the others in order, and draws go on the end', () => {
  const before = held('0:1', 0, 'crossover', 'inout', 'drive');
  assert.deepEqual(placesBefore(before, held('0:1', 1, 'crossover', 'drive'), 1), [0, 2]);
  assert.deepEqual(placesBefore(before, held('0:1', 1, 'crossover', 'drive', 'spin'), 1), [0, 2, null]);
});

test('a card sent off but not played stays', () => {
  const hand = held('0:1', 2, 'crossover', 'inout', 'drive');
  assert.deepEqual(placesBefore(hand, hand, 1), [0, 1, 2]);
});

test('of two of the same card, the one that was played is the one that goes', () => {
  const before = held('0:1', 0, 'crossover', 'crossover', 'drive');
  assert.deepEqual(placesBefore(before, held('0:1', 1, 'crossover', 'drive'), 0), [1, 2]);
  assert.deepEqual(placesBefore(before, held('0:1', 1, 'crossover', 'drive'), 1), [0, 2]);
});

test('a new beat replaces every card, even with the same hand', () => {
  assert.deepEqual(placesBefore(held('0:1', 0, 'drive', 'spin'), held('0:2', 0, 'drive', 'spin'), null), [null, null]);
});

const PHONE = { width: 314, cardWidth: 136, cardHeight: 188, restScale: .9 }, DESKTOP = { width: 1250, cardWidth: 206, cardHeight: 252, restScale: .9 };

test('the fan is symmetric, tilts outwards and is highest in the middle', () => {
  const poses = fanOut(5, -1, DESKTOP).map(p => p.shown);
  assert.equal(poses[2].angle, 0);
  poses.forEach((p, i) => { assert.ok(Math.abs(p.x + poses[4 - i].x) < 1e-9); assert.ok(p.y >= poses[2].y) });
  assert.ok(poses[0].angle < 0 && poses[0].y > poses[1].y);
});

test('every card keeps a strip on screen, whichever is raised', () => {
  for (const size of [PHONE, DESKTOP]) for (let n = 1; n <= 9; n++) for (let raised = -1; raised < n; raised++) {
    const left = (i: number) => places[i].shown.x - size.cardWidth * (i === raised ? .5 : .45), places = fanOut(n, raised, size);
    const note = JSON.stringify({ width: size.width, n, raised });
    for (let i = 0; i < n; i++) assert.ok(left(i) >= -size.width / 2 - 1 && left(i) <= size.width / 2 - 20, note + ' card ' + i);
    for (let i = 1; i < n; i++) assert.ok(left(i) - left(i - 1) >= 12, note + ' strip ' + i);
  }
});

test('the hit area of a raised card stays where the card was', () => {
  const rest = fanOut(5, -1, DESKTOP);
  for (let i = 0; i < 5; i++) assert.deepEqual(fanOut(5, i, DESKTOP)[i].hit, rest[i].hit);
});
