import test from 'node:test';
import assert from 'node:assert/strict';
import { RESTING, step, type PickUp, type PickUpEvent, type Step } from '../src/ui/pickUp.ts';

const press = (i: number, by: 'mouse' | 'touch' = 'mouse', playable = true): PickUpEvent => ({ t: 'press', i, by, x: 100, y: 500, playable });
const moveTo = (y: number, onCourt = false): PickUpEvent => ({ t: 'move', x: 100, y, onCourt });
const release = (onCourt = false): PickUpEvent => ({ t: 'release', onCourt });
const click = (onCourt: boolean): PickUpEvent => ({ t: 'click', onCourt });
const activate = (i: number, playable = true): PickUpEvent => ({ t: 'activate', i, playable });

function run(...events: PickUpEvent[]) {
  let state: PickUp = RESTING; const plays: number[] = [], refusals: number[] = [];
  for (const e of events) {
    const next: Step = step(state, e); state = next.state;
    if (next.play) plays.push(next.play.i);
    if (next.refuse !== undefined) refusals.push(next.refuse);
  }
  return { state, plays, refusals };
}
const wayOf = (state: PickUp) => state.at === 'held' ? state.way : state.at;

test('a click picks a card up, and a click on the court plays it', () => {
  assert.equal(wayOf(run(press(2), release()).state), 'carried');
  assert.deepEqual(run(press(2), release(), moveTo(200, true), click(true)), { state: RESTING, plays: [2], refusals: [] });
});

test('a drag plays on release over the court and nowhere else', () => {
  assert.deepEqual(run(press(1), moveTo(300, true), release(true)).plays, [1]);
  assert.deepEqual(run(press(1), moveTo(300), release(false)), { state: RESTING, plays: [], refusals: [] });
});

test('a tap that wobbles is still a tap', () => {
  assert.equal(wayOf(run(press(1), moveTo(495), release()).state), 'carried');
});

test('a tap raises a card, and a tap on the court plays it', () => {
  const tapped = [press(0, 'touch'), release()];
  assert.equal(wayOf(run(...tapped).state), 'tapped');
  assert.deepEqual(run(...tapped, click(true)).plays, [0]);
  assert.deepEqual(run(...tapped, click(false)), { state: RESTING, plays: [], refusals: [] });
});

test('from the keyboard, the same card twice plays it and another card switches', () => {
  assert.equal(wayOf(run(activate(3)).state), 'keyed');
  assert.deepEqual(run(activate(3), activate(3)).plays, [3]);
  assert.deepEqual(run(activate(3), activate(1)), { state: { at: 'held', i: 1, way: 'keyed', overCourt: false }, plays: [], refusals: [] });
});

test('a held card is put back by cancelling or by pressing it again, and another card takes its place', () => {
  for (const by of ['mouse', 'touch'] as const) {
    const held = [press(1, by), release()];
    assert.deepEqual(run(...held, { t: 'cancel' }).state, RESTING);
    assert.deepEqual(run(...held, press(1, by), release()).state, RESTING);
    const other = run(...held, press(2, by), release()).state;
    assert.ok(other.at === 'held' && other.i === 2);
  }
});

test('an unplayable card is refused once and never held, however it is tried', () => {
  const tries: PickUpEvent[][] = [[press(4, 'mouse', false), release()], [press(4, 'mouse', false), moveTo(300, true), moveTo(200, true), release(true)],
    [press(4, 'touch', false), release()], [press(4, 'touch', false), moveTo(300, true), release(true)], [activate(4, false)]];
  for (const events of tries) {
    const { state, plays, refusals } = run(...events);
    assert.deepEqual([plays, refusals], [[], [4]]);
    assert.notEqual(state.at, 'held');
  }
});

test('a refused tap leaves the card on show until the next tap elsewhere, which does not play it', () => {
  const refused = [press(4, 'touch', false), release()];
  assert.deepEqual(run(...refused).state, { at: 'refused', i: 4 });
  assert.deepEqual(run(...refused, click(true)), { state: RESTING, plays: [], refusals: [4] });
});

test('clicks with nothing held do nothing', () => {
  assert.deepEqual(run(click(true), moveTo(10, true), release(true)), { state: RESTING, plays: [], refusals: [] });
});
