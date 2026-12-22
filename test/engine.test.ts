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

/* A possession about to shoot from Mid with no Pressure, carrying `due` from earlier misses. */
function shooterWithDue(due: number, space: number, rng: () => number): Game {
  const fresh = createGame(rng);
  fresh.start();
  const p = fresh.state.p!;
  return createGame(rng, { ...fresh.state, due, p: { ...p, zone: 'Mid', space, look: { ...p.look, id: 'wall', press: 0 } } });
}
const alwaysMake = () => 0;

test('a miss banks a share of the missed shot as Due, and misses stack', () => {
  const game = shooterWithDue(0, 2, alwaysMiss);
  const pct = game.forecast().pct;
  game.shoot();
  const banked = Math.round(pct * T.dueShare);
  assert.ok(banked > 0);
  assert.equal(game.state.due, banked);
  assert.equal(game.state.summary!.due, banked);

  const again = shooterWithDue(banked, 2, alwaysMiss);
  const boosted = again.forecast().pct;
  assert.equal(boosted, pct + banked, 'Due is added to the next shot');
  again.shoot();
  assert.equal(again.state.due, banked + Math.round(boosted * T.dueShare));
});

test('a make clears Due', () => {
  const game = shooterWithDue(12, 2, alwaysMake);
  game.shoot();
  assert.equal(game.state.summary!.kind === 'shot' && game.state.summary!.made, true);
  assert.equal(game.state.due, 0);
});

test('Due lifts the ceiling of a capped shot, but never past 100%', () => {
  const capped = shooterWithDue(0, 30, alwaysMiss).forecast();
  assert.equal(capped.pct, T.cap.Mid);
  const lifted = shooterWithDue(10, 30, alwaysMiss).forecast();
  assert.equal(lifted.pct, T.cap.Mid + 10);
  assert.equal(shooterWithDue(60, 30, alwaysMiss).forecast().pct, 100);
});

test('a shot that cannot keep the game alive is flagged before it is taken', () => {
  assert.equal(gameBehindBy(T.target, T.poss).forecast().futile, false);
  /* last possession, three points short: only a three keeps the target in reach */
  const needsThree = gameBehindBy(3, 1);
  assert.equal(needsThree.forecast().futile, false, 'a three from the Arc is enough');
  const fromMid = createGame(alwaysMiss, { ...needsThree.state, p: { ...needsThree.state.p!, zone: 'Mid' } });
  assert.equal(fromMid.forecast().futile, true, 'a two is not');
});
