import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, type Game } from '../src/engine/game.ts';
import { T } from '../src/engine/rules.ts';

const bestShotPoints = Math.max(...Object.values(T.pts));
/* A roll this high misses every shot, since no ceiling reaches 100%. */
const alwaysMiss = () => 0.999;

/* A game about to shoot, needing `behind` points with `possLeft` possessions left, this one included. */
function gameBehindBy(behind: number, possLeft: number): Game {
  const fresh = createGame(alwaysMiss);
  fresh.start();
  return createGame(alwaysMiss, { ...fresh.state, score: T.target - behind, possLeft });
}

test('the game is lost as soon as the remaining possessions cannot reach the target', () => {
  const game = gameBehindBy(3 * bestShotPoints + 1, 4);
  game.shoot();
  assert.equal(game.state.phase, 'lost');
  assert.equal(game.state.possLeft, 3);
  assert.deepEqual(game.next(), [], 'a lost game does not start another possession');
});

test('the game goes on while the best shot on every remaining possession would still reach the target', () => {
  const game = gameBehindBy(3 * bestShotPoints, 4);
  game.shoot();
  assert.equal(game.state.phase, 'summary');
  assert.equal(game.state.possLeft, 3);
});

test('missing on the last possession loses the game', () => {
  const game = gameBehindBy(1, 1);
  game.shoot();
  assert.equal(game.state.phase, 'lost');
  assert.equal(game.state.possLeft, 0);
});

test('spare Space is exactly what can be given up without lowering the shot', () => {
  const fresh = createGame(alwaysMiss);
  fresh.start();
  const p = fresh.state.p!;
  const noPressure = { ...p.look, id: 'wall' as const, press: 0 };
  const withSpace = (space: number) => createGame(alwaysMiss, { ...fresh.state, p: { ...p, look: noPressure, space } }).forecast();

  const plenty = withSpace(30);
  assert.ok(plenty.spare > 0);
  assert.equal(plenty.pct, plenty.cap);
  const justEnough = withSpace(30 - plenty.spare);
  assert.equal(justEnough.pct, plenty.pct);
  assert.equal(justEnough.spare, 0);
  assert.ok(withSpace(30 - plenty.spare - 1).pct < plenty.pct);
});
