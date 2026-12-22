import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeLabels } from '../src/ui/labelLayout.ts';
import { poseFor } from '../src/ui/pose.ts';
import type { Snap } from '../src/engine/game.ts';

const at = (space: number, more: Partial<Snap> = {}): Snap => ({ zone: 'Arc', space, offBalance: null, contest: false, ...more });
const gap = (s: Snap) => { const p = poseFor(s); return p.pz - p.dz };

test('labels never overlap or leave the free part of the stage', () => {
  const width = 150, right = 390;
  for (let meX = 0; meX <= right; meX += 10) for (let ahead = 20; ahead <= 200; ahead += 20) {
    const { me, him } = placeLabels({ headX: meX, width }, { headX: meX + ahead, width }, right);
    assert.ok(me >= 0 && me + width <= him && him + width <= right, 'at ' + meX + ', him ' + ahead + ' ahead: ' + me + ', ' + him);
  }
});

test('a label with room to itself is centred over its player', () => {
  assert.deepEqual(placeLabels({ headX: 200, width: 100 }, { headX: 500, width: 100 }, 1000), { me: 150, him: 450 });
  assert.equal(placeLabels({ headX: 200, width: 0 }, { headX: 230, width: 100 }, 1000).him, 180);
});

test('the gap to the defender grows with every point of Space, up to a limit', () => {
  for (let space = 0; space < 12; space++) assert.ok(gap(at(space + 1)) > gap(at(space)), 'Space ' + space);
  assert.equal(gap(at(40)), gap(at(12)));
});

test('off-balance tips the defender the way he was knocked', () => {
  assert.equal(poseFor(at(3)).stumble, 0);
  assert.equal(poseFor(at(3, { offBalance: 'Left' })).stumble, -poseFor(at(3, { offBalance: 'Right' })).stumble);
});
