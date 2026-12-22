/* What the tutorial says at each step, and the demonstrations two of its steps run on the real screen.
   The demonstrations draw doctored copies of the game, so the game itself is never touched. */
import { T } from '../engine/rules.ts';
import type { Game } from '../engine/game.ts';
import { exampleCards } from './cardFace.ts';
import { readout } from './preview.ts';
import type { TutorialStep } from './tutorial.ts';
import type { View } from './view.ts';

export interface TourStage {
  game: Game;
  view: View;
  reducedMotion: boolean;
  drawShotMeter(game: Game): void;
  drawCourtStatus(game: Game): void;
}

const SHOT_DEMO = { tick: 220, holdTicks: 4, mostSpace: 20 };
const OFF_BALANCE_DEMO = { move: 450, tipped: 1700, balanced: 900 };

/* The game with this much Space and his Pressure cleared. */
function withSpace(game: Game, space: number): Game {
  const copy = game.fork(), p = copy.state.p!;
  p.space = space; p.guard = p.look.press;
  return copy;
}
function spaceToReachCeiling(game: Game) {
  const short = (space: number) => { const r = readout(withSpace(game, space)); return r.pct < r.cap };
  let space = 0;
  while (space < SHOT_DEMO.mostSpace && short(space)) space++;
  return space;
}
/* Fills and drains the shot meter. */
function demonstrateShotMeter({ game, reducedMotion, drawShotMeter }: TourStage) {
  if (reducedMotion) return () => {};
  const full = spaceToReachCeiling(game);
  let space = 0, step = 1, hold = 0;
  const show = () => drawShotMeter(withSpace(game, space));
  const timer = window.setInterval(() => {
    if (hold) { hold--; return }
    space += step;
    if (space <= 0 || space >= full) { step = -step; hold = SHOT_DEMO.holdTicks }
    show();
  }, SHOT_DEMO.tick);
  show();
  return () => { clearInterval(timer); drawShotMeter(game) };
}
/* Knocks the defender off-balance and lets him recover, over and over. */
function demonstrateOffBalance({ game, view, reducedMotion, drawCourtStatus }: TourStage) {
  let timer = 0;
  function pose(shown: Game, ms: number) { drawCourtStatus(shown); const s = shown.snap(); if (s) view.glide(s, ms) }
  function show(offBalance: boolean) {
    const copy = game.fork(); copy.state.p!.offBalance = offBalance;
    pose(copy, reducedMotion ? 0 : OFF_BALANCE_DEMO.move);
    if (!reducedMotion) timer = window.setTimeout(() => show(!offBalance), OFF_BALANCE_DEMO.move + (offBalance ? OFF_BALANCE_DEMO.tipped : OFF_BALANCE_DEMO.balanced));
  }
  show(true);
  return () => { clearTimeout(timer); pose(game, 0) };
}

export const tourSteps = (stage: TourStage): TutorialStep[] => [
  { target: '#score', title: 'Welcome to Iso Night', body: '<p>Iso Night is a 1v1 basketball deckbuilding game. You have a limited number of possessions to score a target number of points.</p>' },
  { target: '.steps', title: 'Three beats', body: '<p>Each possession is up to ' + T.beats + ' beats. Every beat you draw a new hand and get your energy back. This bar shows which beat you are on.</p>' },
  { target: '.rule', title: 'Defensive look', body: '<p>Each beat the defender shows a look. It changes one rule for that beat only, so read it before you play.</p>' },
  { target: '.stat-box.energy', title: 'Energy', body: '<p>Cards cost energy, shown in the corner of each card. You get ' + T.energy + ' each beat.</p>' },
  { target: '.stat-box.space', title: 'Space', body: '<p>Build Space from your defender by playing certain cards. Each point of Space adds a ' + T.per + '% chance to make your shot and carries into the next beat.</p>' + exampleCards('hesi') },
  { target: '.stat-box.press', title: 'Pressure', body: '<p>The defender brings Pressure every beat. If you end a beat with any Pressure you lose half your Space, or, if you have 0 Space, the ball is stolen for a turnover. Cards like this clear it.</p>' + exampleCards('protect') },
  { target: '#shot', stage: () => demonstrateShotMeter(stage), title: 'Your shot', body: '<p>The shot meter shows your chance to score. Increase it by clearing Pressure and building Space.</p>' },
  { target: '.smg.max', title: 'Maximum', body: '<p>Every spot on the floor has a maximum shot: ' + T.cap.Arc + '% from the Arc, ' + T.cap.Mid + '% from Mid and ' + T.cap.Paint + '% in the Paint. The dotted line on the meter marks it, and Space past it is wasted. Drive in for a higher maximum, or raise it with a card such as Stepback.</p>' },
  { target: '#shoot', title: 'Shoot', body: '<p>Press Shoot when you like your chances. Make or miss, the possession is over.</p>' },
  { target: '#end', title: 'End beat', body: '<p>Done playing cards but not ready to shoot? End the beat to face a new look with a fresh hand. Your accumulated Space and position on the court carry over between beats.</p>' },
  { target: () => stage.view.himBounds(), stage: () => demonstrateOffBalance(stage), title: 'Off-balance', body: '<p>Some cards knock your defender off-balance. That adds ' + T.offBalance + '% to your shot percentage, or some cards have extra bonuses against an off-balance defender.</p>' + exampleCards('inout', 'spin') },
];
