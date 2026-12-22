import test from 'node:test';
import assert from 'node:assert/strict';
import { createLesson, withSpace, type Lesson } from '../src/ui/lesson.ts';
import type { Game } from '../src/engine/game.ts';
import { T } from '../src/engine/rules.ts';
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
  const lesson = createLesson('firstVisit'), said = new Set<string>();
  /* true of the game at the step whose text has the phrase */
  const CLAIMS: Record<string, (game: Game) => boolean> = {
    'at 0%': game => game.forecast().pct === 0,
    'Space is now 5': game => game.state.p!.space === 5,
    'percentage to 30%': game => game.forecast().pct === 30,
    'Pressure is now 0': game => game.pressLeft() === 0,
    'all of your Space is safe': game => game.forecast().lose === 0,
    'percentage to 45%': game => game.forecast().pct === 45,
    'takes half your Space': game => game.forecast().lose === Math.ceil(game.state.p!.space / 2),
    'only worth 2 points': () => T.pts.Mid === 2 && T.pts.Paint === 2,
    'made basket is worth 3': game => game.forecast().pts === 3,
    'It’s free': game => { const { cost, spend, offBalance } = game.effectOf('drive'); return !cost && !spend && offBalance < 0 },
    '60% chance': game => game.forecast().pct === 60,
    'as high as 80%': game => game.forecast().cap === 80,
    'cost 2 energy': game => game.costOf('crossover') === 2,
    'Reach In': game => game.state.p!.look.id === 'reach',
    'adds up to 100%': game => { const p = game.state.p!; return T.base[p.zone] + T.per * p.space + T.offBalance === 100 && p.offBalance },
    'maximum of 80%': game => { const f = game.forecast(); return f.pct === 80 && f.cap === 80 },
    '90%, and no Pressure left': game => game.forecast().pct === 90 && game.pressLeft() === 0,
  };
  takeLesson(lesson, at => {
    const step = lesson.steps[at], text = step.body;
    for (const [phrase, holds] of Object.entries(CLAIMS)) if (text.includes(phrase)) { said.add(phrase); assert.ok(holds(lesson.game), step.title + ': ' + phrase) }
    for (const figure of text.match(/\d+%/g) ?? []) assert.ok(Object.keys(CLAIMS).some(phrase => phrase.includes(figure) && text.includes(phrase)), step.title + ': ' + figure + ' is not checked');
  });
  assert.deepEqual([...said].sort(), Object.keys(CLAIMS).sort(), 'every claim is still in the wording');
});

test('filling the meter for show leaves the game alone', () => {
  const { game } = createLesson('firstVisit'), before = structuredClone(game.state);
  assert.equal(withSpace(game, 4).forecast().pct, T.base.Arc + 4 * T.per);
  assert.deepEqual(game.state, before);
});
