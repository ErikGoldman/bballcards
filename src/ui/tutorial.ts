/* Runs the lesson: the coach's box, which stands beside whatever each step is about, and reporting how it went.
   The lesson itself is in lesson.ts. */
import { $ } from './dom.ts';
import type { Game } from '../engine/game.ts';
import { markKeywords } from './keywords.ts';
import { createLesson, withSpace, type Lesson, type LessonStep, type LessonSubject } from './lesson.ts';
import { placePopup, type Box } from './popupPlace.ts';
import type { Session } from './session.ts';
import { freeWidth } from './stageArea.ts';
import type { ObserveTutorial, TutorialObserver, TutorialOpener, TutorialOutcome } from './tutorialObserver.ts';

/* Not isoNight.tutorialSeen, which marks players who saw the tour this lesson replaced: they get the lesson once too. */
const SEEN_KEY = 'isoNight.lessonSeen';

/* localStorage throws in some sandboxed frames; there the tutorial simply runs on every visit. */
export function tutorialSeen(): boolean {
  try { return localStorage.getItem(SEEN_KEY) === '1' } catch { return false }
}
function markTutorialSeen() {
  try { localStorage.setItem(SEEN_KEY, '1') } catch { /* nothing to remember it in */ }
}

export interface TutorialHooks {
  /* put the lesson on screen in place of the player's game */
  onEnter(lesson: Session): void;
  /* bring the player's game back */
  onLeave(): void;
  /* the lesson moved on without anything happening in its game */
  onReadOn(): void;
  /* show the shot meter for this game rather than the one on screen */
  drawMeter(shown: Game): void;
  /* where the card the lesson is asking for stands when raised */
  askedCard(): Box;
}
export interface Tutorial {
  open(openedBy: TutorialOpener): void;
  isOpen(): boolean;
  /* Has the coach say what goes with the step the lesson is on. */
  render(): void;
}

interface Run { lesson: Lesson; observer: TutorialObserver; shown: number }

const METER_FILL = { tick: 170, holdTicks: 5 };
/* Fills the meter to its maximum and drains it again, over and over. Returns how to stop. */
function keepFillingMeter(game: Game, draw: (shown: Game) => void): () => void {
  let space = 0, step = 1, hold = 0;
  const isFull = () => { const f = withSpace(game, space).forecast(); return f.pct >= f.cap };
  const timer = setInterval(() => {
    if (hold) { hold--; return }
    space += step;
    if (space <= 0 || isFull()) { step = -step; hold = METER_FILL.holdTicks }
    draw(withSpace(game, space));
  }, METER_FILL.tick);
  return () => { clearInterval(timer); draw(game) };
}

const boxOf = (selector: string): Box => $(selector).getBoundingClientRect();
function around(a: Box, b: Box): Box {
  const left = Math.min(a.left, b.left), top = Math.min(a.top, b.top);
  return { left, top, width: Math.max(a.left + a.width, b.left + b.width) - left, height: Math.max(a.top + a.height, b.top + b.height) - top };
}
const inset = (b: Box, by: number): Box => ({ left: b.left + by, top: b.top + by, width: b.width - 2 * by, height: b.height - 2 * by });
/* The court without the panel that lies over part of it at some sizes. */
const openCourt = (): Box => { const stage = $('#stage'), { left, top, height } = stage.getBoundingClientRect(); return { left, top, width: freeWidth({ stage, panel: $('#side') }), height } };

const SPOT_ROOM = 6;

export function createTutorial(reducedMotion: boolean, observe: ObserveTutorial, hooks: TutorialHooks): Tutorial {
  const app = $('#app'), bar = $('#lesson-bar'), coach = $('#coach'), shade = $('#coach-shade');
  let run: Run | null = null, stopFilling = () => {};
  shade.innerHTML = '<i></i>';
  const spot = shade.querySelector('i')!;

  const onLastStep = ({ lesson, shown }: Run) => shown === lesson.steps.length - 1;
  const currentStep = ({ lesson }: Run) => lesson.steps[lesson.at];
  function reportEnd({ observer }: Run, outcome: TutorialOutcome) { markTutorialSeen(); observer.onEnd(outcome) }
  function leave() {
    run = null; stopFilling(); stopFilling = () => {};
    bar.hidden = coach.hidden = shade.hidden = true; app.classList.remove('coaching');
    hooks.onLeave();
  }
  /* On the last step the run has already been reported as finished. */
  function skip(current: Run) { if (!onLastStep(current)) reportEnd(current, 'skipped'); leave() }
  function readOn(current: Run, fromKeyboard: boolean) {
    if (onLastStep(current)) { leave(); return }
    current.lesson.readOn(); hooks.onReadOn();
    /* the button that had the focus went away with its step */
    if (fromKeyboard) focusAsked();
  }

  function focusAsked() { document.querySelector<HTMLElement>('.slot.wanted .card, .big.wanted')?.focus() }
  function askedBox(step: LessonStep): Box {
    if ('button' in step) throw new Error('Nothing is asked for');
    return step.asks.t === 'play' ? hooks.askedCard() : boxOf('.big.wanted');
  }
  const SUBJECTS: Record<LessonSubject, (step: LessonStep) => Box> = {
    middle: () => ({ left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 }),
    court: () => inset(openCourt(), SPOT_ROOM),
    yourStats: () => boxOf('.player-label.me'),
    pressure: () => boxOf('.stat-box.press'),
    meter: () => boxOf('#shotm'),
    maximum: () => around(boxOf('.smb'), boxOf('.smc')),
    asked: askedBox,
  };
  function place(step: LessonStep) {
    const subject = SUBJECTS[step.about](step), lit = inset(subject, -SPOT_ROOM), size = { width: coach.offsetWidth, height: coach.offsetHeight };
    Object.assign(spot.style, { left: lit.left + 'px', top: lit.top + 'px', width: lit.width + 'px', height: lit.height + 'px' });
    if (step.about === 'middle') { coach.style.left = (innerWidth - size.width) / 2 + 'px'; coach.style.top = (innerHeight - size.height) / 2 + 'px'; return }
    /* The cards at rest reach outside the raised card's place, and must stay in reach. The stats and the meter are what it talks about. */
    const keepOff = step.about === 'asked' ? [...document.querySelectorAll('.hit, .player-label, #shotm')].map(el => el.getBoundingClientRect()) : [];
    const at = placePopup(lit, size, { width: innerWidth, height: innerHeight }, [boxOf('#lesson-bar'), ...keepOff]);
    coach.dataset.side = at.side; coach.style.left = at.left + 'px'; coach.style.top = at.top + 'px'; coach.style.setProperty('--pointer', at.pointer + 'px');
  }
  function speak(current: Run) {
    const step = currentStep(current), reading = 'button' in step;
    $('#lesson-count').textContent = (current.lesson.at + 1) + ' / ' + current.lesson.steps.length;
    coach.innerHTML = '<h2>' + step.title + '</h2><p>' + markKeywords(step.body) + '</p>' + (reading ? '<button class="big go">' + step.button + '</button>' : '');
    coach.classList.toggle('asking', !reading); coach.classList.toggle('in-middle', step.about === 'middle');
    spot.classList.toggle('none', step.about === 'middle');
    shade.hidden = !reading;
    place(step);
    stopFilling(); stopFilling = reading && step.fillsMeter && !reducedMotion ? keepFillingMeter(current.lesson.game, hooks.drawMeter) : () => {};
    const on = coach.querySelector<HTMLElement>('.big');
    if (on) { on.onclick = e => readOn(current, e.detail === 0); on.focus({ preventScroll: true }) }
    /* From the keyboard the focus is still on a card, whose popup would hide what is asked for next. */
    else if (document.querySelector('.card:focus-visible')) focusAsked();
  }
  $('#lesson-skip').onclick = () => { if (run) skip(run) };
  addEventListener('resize', () => requestAnimationFrame(() => { if (run) place(currentStep(run)) }));

  return {
    open(openedBy) {
      if (run) return;
      const lesson = createLesson(openedBy);
      run = { lesson, observer: observe(openedBy, lesson.steps.map(step => step.title)), shown: -1 };
      bar.hidden = coach.hidden = false; app.classList.add('coaching');
      hooks.onEnter(lesson);
    },
    isOpen: () => !!run,
    render() {
      if (!run || run.shown === run.lesson.at) return;
      run.shown = run.lesson.at;
      speak(run);
      run.observer.onStep(run.shown);
      /* Scoring is the end of the lesson, whether or not the player stays to press the last button. */
      if (onLastStep(run)) reportEnd(run, 'finished');
    },
  };
}
