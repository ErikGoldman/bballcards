/* The tutorial's lesson: one arranged possession, played for real on the engine, where only the taught action is allowed.
   Data and logic only, no DOM, so test/lesson.test.ts can play it through and check every figure the wording gives. */
import { createGame, type GameState } from '../engine/game.ts';
import { CARDS, LOOKS, T, type CardId } from '../engine/rules.ts';
import { performIn, type PlayerAction, type Session } from './session.ts';
import type { TutorialOpener } from './tutorialObserver.ts';

type TaughtAction = { t: 'play'; card: CardId } | { t: 'endBeat' } | { t: 'shoot' };
/* parts of the screen a step is about, which are lit up while it is shown */
export type LessonTopic = 'space' | 'press' | 'zone' | 'energy' | 'max';

export type LessonStep = {
  title: string;
  /* trusted HTML. Has to fit in the place of the top bar and beat bar on a small phone: about 170 characters, or 140 beside a button. */
  body: string;
  about: LessonTopic[];
} & (
  /* shot: the chance to score once it is done, or for the shot itself, the chance it was taken at */
  | { asks: TaughtAction; shot: number }
  /* nothing to do but read, then press this button */
  | { button: string }
);

const play = (card: CardId): TaughtAction => ({ t: 'play', card });

/* Each step says why before the player acts, and opens with what their last action did. */
const TAUGHT: LessonStep[] = [
  { title: 'How to score', button: 'Let’s go', about: ['space', 'press'],
    body: 'Get <b>Space</b> from your defender. More Space, better shot. Then shoot! Your numbers float over your head, his over his.' },
  { title: 'Make Space', asks: play('crossover'), shot: 30, about: ['space'],
    body: 'Pick up <b>Crossover</b> and put it on the court. It makes Space, with extra for being your first card, and knocks him off-balance.' },
  { title: 'Watch his Pressure', asks: play('protect'), shot: 45, about: ['press'],
    body: 'Now your shot is 30%. But his <b>Pressure</b> is about to take 3 of your Space. Play <b>Protect the Ball</b> to clear it.' },
  { title: 'Get closer', asks: play('drive'), shot: 60, about: ['zone'],
    body: '45%, and your Space is safe. Shots are easier from close up, so <b>Drive</b> in. While he is off-balance, it costs you no Space.' },
  { title: 'Shoot or wait?', asks: { t: 'endBeat' }, shot: 45, about: ['energy'],
    body: '60%! You could shoot, but you have time. Cards cost energy, and yours is low. <b>End the beat</b> to refill it and draw new cards. You keep your Space.' },
  { title: 'He is back', asks: play('crossover'), shot: 75, about: ['press'],
    body: 'New beat, new Pressure, new trick: he is <b>Reaching In</b>, so Crossover costs 2 energy. It is still your best first card. Play it.' },
  { title: 'Clear it again', asks: play('protect'), shot: 80, about: ['press'],
    body: '75%! He still has Pressure on you, and it counts when you shoot too. <b>Protect the Ball</b> before you do.' },
  { title: 'Raise your maximum', asks: play('drive'), shot: 90, about: ['max'],
    body: '80% is the most you can get from here, however much Space you make. The maximum is higher up close, so <b>Drive</b> once more.' },
  { title: 'Take the shot', asks: { t: 'shoot' }, shot: 90, about: [],
    body: '90%, and no Pressure left. It will not get better than this. <b>Shoot!</b>' },
];

const FINISH: Record<TutorialOpener, LessonStep> = {
  firstVisit: { title: 'Bucket!', button: 'Play', about: [],
    body: 'Make Space, clear his Pressure, shoot. Now the real game: ' + T.target + ' points in ' + T.poss + ' possessions. His trick changes every beat and shows up here.' },
  helpButton: { title: 'Bucket!', button: 'Back to my game', about: [],
    body: 'Make Space, clear his Pressure, shoot. That is the whole idea. Your game is just as you left it.' },
};

export const lessonSteps = (openedBy: TutorialOpener): LessonStep[] => [...TAUGHT, FINISH[openedBy]];

const TRAP = LOOKS.find(look => look.id === 'trap')!;

/* possNo is one no real possession has, so nothing on screen mistakes this deal for the player's own game.
   draw is dealt from its end and is exactly the second beat's hand, so the pile is never shuffled. */
const arrangedGame = (): GameState => ({
  phase: 'play', score: 0, target: T.target, possLeft: T.poss, possNo: -1, due: 0, summary: null, log: '',
  draw: ['hesi', 'pump', 'drive', 'protect', 'crossover'], discard: [],
  p: {
    beat: 1, energy: T.energy, space: 0, made: 0, absorb: 0, guard: 0, played: 0, lift: 0, zone: 'Arc', offBalance: false, side: 'Left',
    hand: ['crossover', 'protect', 'drive', 'snatch'], look: { id: TRAP.id, name: TRAP.name, rule: TRAP.rule, press: 4 },
  },
});
/* Always the lowest roll: the second look is Reach In with 4 Pressure, and the shot goes in. */
const ARRANGED_LUCK = () => 0;

function askFor(step: LessonStep): string {
  if ('button' in step) return 'press ' + step.button;
  switch (step.asks.t) {
    case 'play': return 'play ' + CARDS[step.asks.card].name;
    case 'endBeat': return 'press End beat';
    case 'shoot': return 'press Shoot';
  }
}

export interface Lesson extends Session {
  readonly steps: LessonStep[];
  /* the step the player is on, as an index into steps */
  readonly at: number;
  /* The step's button was pressed. */
  readOn(): void;
}

export function createLesson(openedBy: TutorialOpener): Lesson {
  const game = createGame(ARRANGED_LUCK, arrangedGame()), steps = lessonSteps(openedBy);
  let at = 0;
  function wants(action: PlayerAction): boolean {
    const step = steps[at];
    if ('button' in step || step.asks.t !== action.t) return false;
    return action.t !== 'play' || (step.asks.t === 'play' && game.state.p?.hand[action.i] === step.asks.card);
  }
  return {
    game, steps, wants,
    get at() { return at },
    check: action => wants(action) ? { ok: true } : { ok: false, reason: 'First, ' + askFor(steps[at]) },
    perform(action) { const events = performIn(game, action); at++; return events },
    readOn() { if ('button' in steps[at] && at < steps.length - 1) at++ },
  };
}
