/* The tutorial's lesson: one arranged possession, played for real on the engine, where only the taught action is allowed.
   Data and logic only, no DOM, so test/lesson.test.ts can play it through and check every figure the wording gives. */
import { createGame, type Game, type GameState } from '../engine/game.ts';
import { CARDS, LOOKS, T, type CardId } from '../engine/rules.ts';
import { performIn, type PlayerAction, type Session } from './session.ts';
import type { TutorialOpener } from './tutorialObserver.ts';

type TaughtAction = { t: 'play'; card: CardId } | { t: 'endBeat' } | { t: 'shoot' };
/* What a step is about, which its box stands beside: a part of the screen, or the middle of it when it is about none. */
export type LessonSubject = 'middle' | 'court' | 'yourStats' | 'pressure' | 'meter' | 'maximum' | 'asked';

export type LessonStep = {
  title: string;
  /* plain text; the coach marks the game's own words in it */
  body: string;
} & (
  /* shot: the chance to score once it is done, or for the shot itself, the chance it was taken at */
  | { asks: TaughtAction; about: 'asked'; shot: number }
  /* Nothing to do but read, then press this button. fillsMeter: the meter fills up and drains again meanwhile. */
  | { button: string; about: Exclude<LessonSubject, 'asked'>; fillsMeter?: true }
);

const read = (about: Exclude<LessonSubject, 'asked'>, title: string, body: string, button = 'Next'): LessonStep => ({ about, title, body, button });
const ask = (asks: TaughtAction, shot: number, title: string, body: string): LessonStep => ({ about: 'asked', asks, shot, title, body });
const play = (card: CardId): TaughtAction => ({ t: 'play', card });

/* An idea is explained first, beside the thing it is about, and the next step has the player use it. */
const TAUGHT: LessonStep[] = [
  read('middle', 'Tutorial', 'Welcome to Iso Night, a 1v1 basketball deckbuilder game! Let’s play your first possession.', 'Start'),
  { about: 'meter', button: 'Next', fillsMeter: true, title: 'Fill your shot meter',
    body: 'The goal of the game is to create Space from your defender. Space fills up the shot meter, which is your chance to make the shot. When you’re ready, hit the Shoot button to let it fly!' },
  read('yourStats', 'Make some Space', 'You start with zero Space, so your shot chance is at 0%. Let’s make some Space to increase our odds.'),
  ask(play('crossover'), 30, 'Play Crossover', 'Pick up Crossover and put it on the court. It makes Space, with extra for being your first card, and knocks your defender off-balance.'),
  read('yourStats', 'You made Space', 'Your Space is now 5 and the defender is off-balance, which has moved your shot percentage to 30%.'),
  read('pressure', 'Pressure', 'Pressure comes from your defender, who brings more each phase. Clear it before the phase ends, or the defender takes half your Space. If you have no Space, the defender steals the ball!'),
  ask(play('protect'), 45, 'Clear the Pressure', 'Play Protect the Ball to clear the defender’s Pressure.'),
  read('pressure', 'Pressure cleared', 'The defender’s Pressure is now 0, so all of your Space is safe. That moved your shot percentage to 45%.'),
  read('court', 'Closer or further', 'Some cards move you closer to the hoop, and others further away. Closer shots are more likely to go in, but are only worth 2 points. At your current position, a made basket is worth 3.'),
  ask(play('drive'), 60, 'Move closer', 'Play Drive to move in. It’s free, but it removes the defender’s off-balance status.'),
  ask({ t: 'endBeat' }, 45, 'Shoot or wait?', 'You have a 60% chance to make this shot, but at this position you can get it as high as 80%. End the phase to refill your energy and draw new cards.'),
  ask(play('crossover'), 75, 'A new phase', 'The defender brings new Pressure and a new trick: Reach In, which makes Crossover cost 2 energy. It is still your best first card. Play it.'),
  ask(play('protect'), 80, 'Clear it again', 'Play Protect the Ball to clear the Pressure and make all of your Space count.'),
  read('maximum', 'Your maximum', 'Your shot now adds up to 100%, but mid-range shots have a maximum of 80%. The dotted line marks your maximum.'),
  ask(play('drive'), 90, 'Raise your maximum', 'Drive closer to the basket to increase your maximum shot percentage.'),
  ask({ t: 'shoot' }, 90, 'Take the shot', '90%, and no Pressure left. Shoot!'),
];

const FINISH: Record<TutorialOpener, LessonStep> = {
  firstVisit: read('middle', 'Swish!', 'Now let’s play a real game and see how you do. Try to score ' + T.target + ' points using your ' + T.poss + ' possessions.', 'Play'),
  helpButton: read('middle', 'Swish!', 'That’s how it’s done. Your game is just as you left it.', 'Back to my game'),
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
    case 'endBeat': return 'press End phase';
    case 'shoot': return 'press Shoot';
  }
}

/* The game as it would be with this much Space and the Pressure cleared, for filling the meter without playing anything. */
export function withSpace(game: Game, space: number): Game {
  const copy = game.fork(), p = copy.state.p!;
  p.space = space; p.guard = p.look.press;
  return copy;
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
