import test from 'node:test';
import assert from 'node:assert/strict';
import { createLesson, lessonSteps, type Lesson } from '../src/ui/lesson.ts';
import type { PlayerAction } from '../src/ui/session.ts';

const everyAction = ({ game }: Lesson): PlayerAction[] =>
  [...(game.state.p?.hand ?? []).map((_, i): PlayerAction => ({ t: 'play', i })), { t: 'endBeat' }, { t: 'shoot' }];

/* Takes every step of the lesson, looking in at each before moving on. */
function takeLesson(lesson: Lesson, look: (at: number, allowed: PlayerAction[]) => void = () => {}) {
  while (lesson.at < lesson.steps.length - 1) {
    const at = lesson.at, allowed = everyAction(lesson).filter(action => lesson.check(action).ok);
    look(at, allowed);
    if ('button' in lesson.steps[at]) lesson.readOn(); else lesson.perform(allowed[0]);
    assert.equal(lesson.at, at + 1);
  }
}

test('the lesson plays through with the shot at every figure it promises', () => {
  const lesson = createLesson('firstVisit'), shots: number[] = [];
  assert.equal(lesson.game.forecast().pct, 0);
  while (lesson.at < lesson.steps.length - 1) {
    const step = lesson.steps[lesson.at];
    if ('button' in step) { lesson.readOn(); continue }
    const action = everyAction(lesson).find(lesson.wants)!, events = lesson.perform(action);
    assert.ok(events.length, step.title + ' is playable');
    const { summary } = lesson.game.state, shot = summary?.kind === 'shot' ? summary.pct : lesson.game.forecast().pct;
    assert.equal(shot, step.shot, step.title);
    shots.push(shot);
  }
  assert.deepEqual(shots, [30, 45, 60, 45, 75, 80, 90, 90]);
  assert.ok(lesson.game.state.summary?.made, 'the shot goes in');
});

test('each step allows the taught action and nothing else, and says what to do instead', () => {
  const lesson = createLesson('firstVisit');
  takeLesson(lesson, (at, allowed) => {
    const step = lesson.steps[at];
    assert.equal(allowed.length, 'button' in step ? 0 : 1, step.title);
    assert.deepEqual(everyAction(lesson).filter(lesson.wants), allowed);
    for (const action of everyAction(lesson)) {
      const verdict = lesson.check(action);
      if (!verdict.ok) assert.match(verdict.reason, /^First, (play|press) \w/);
    }
  });
  assert.ok(everyAction(lesson).every(action => !lesson.check(action).ok), 'nothing left to do at the end');
});

test('what the coach says about the lesson is true of the game', () => {
  const lesson = createLesson('firstVisit');
  takeLesson(lesson, at => {
    const { body } = lesson.steps[at], { game } = lesson, shot = /^(?:Now your shot is )?(\d+)%/.exec(body);
    if (shot) assert.equal(+shot[1], game.forecast().pct, body);
    if (body.includes('take 3 of your Space')) assert.equal(game.forecast().lose, 3);
    if (body.includes('costs 2 energy')) assert.equal(game.costOf('crossover'), 2);
    if (body.includes('Reaching In')) assert.equal(game.state.p!.look.id, 'reach');
    if (body.includes('costs you no Space')) assert.equal(game.effectOf('drive').spend, 0);
    if (body.includes('is the most you can get')) assert.equal(game.forecast().pct, game.forecast().cap);
    if (body.includes('no Pressure left')) assert.equal(game.pressLeft(), 0);
  });
});

test('every step fits the room the coach has', () => {
  for (const opener of ['firstVisit', 'helpButton'] as const)
    for (const step of lessonSteps(opener)) assert.ok(step.body.replace(/<[^>]+>/g, '').length <= ('button' in step ? 140 : 170), step.title + ' is too long');
});
