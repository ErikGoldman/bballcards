/* Runs the lesson: the coach who talks the player through it, in the place of the top bar, and reporting how it went.
   The lesson itself is in lesson.ts. */
import { $ } from './dom.ts';
import { createLesson, type Lesson } from './lesson.ts';
import type { Session } from './session.ts';
import type { ObserveTutorial, TutorialObserver, TutorialOpener } from './tutorialObserver.ts';

const SEEN_KEY = 'isoNight.tutorialSeen';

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
}
export interface Tutorial {
  open(openedBy: TutorialOpener): void;
  isOpen(): boolean;
  /* Has the coach say what goes with the step the lesson is on. */
  render(): void;
}

interface Run { lesson: Lesson; observer: TutorialObserver; shown: number }

export function createTutorial(observe: ObserveTutorial, hooks: TutorialHooks): Tutorial {
  const app = $('#app'), coach = $('#coach');
  let run: Run | null = null;

  const isLast = ({ lesson }: Run) => lesson.at === lesson.steps.length - 1;
  function leave() {
    run = null;
    coach.hidden = true; app.classList.remove('coaching'); delete app.dataset.about;
    hooks.onLeave();
  }
  function skip({ observer }: Run) { markTutorialSeen(); observer.onEnd('skipped'); leave() }
  /* The button goes away with its step, so from the keyboard the player is taken to what comes next. */
  function readOn(current: Run, fromKeyboard: boolean) {
    if (isLast(current)) { leave(); return }
    current.lesson.readOn(); hooks.onReadOn();
    if (fromKeyboard) $('.slot.wanted .card').focus();
  }
  function speak(current: Run) {
    const step = current.lesson.steps[current.lesson.at];
    coach.innerHTML = '<h2>' + step.title + '</h2><p>' + step.body + '</p>' +
      ('button' in step ? '<button class="big go coach-on">' + step.button + '</button>' : '') +
      (isLast(current) ? '' : '<button class="coach-skip">Skip<span> tutorial</span></button>');
    app.dataset.about = step.about.join(' ');
    const on = coach.querySelector<HTMLElement>('.coach-on'), skipButton = coach.querySelector<HTMLElement>('.coach-skip');
    if (on) { on.onclick = e => readOn(current, e.detail === 0); on.focus({ preventScroll: true }) }
    if (skipButton) skipButton.onclick = () => skip(current);
  }

  return {
    open(openedBy) {
      if (run) return;
      const lesson = createLesson(openedBy);
      run = { lesson, observer: observe(openedBy, lesson.steps.map(step => step.title)), shown: -1 };
      coach.hidden = false; app.classList.add('coaching');
      hooks.onEnter(lesson);
    },
    isOpen: () => !!run,
    render() {
      if (!run || run.shown === run.lesson.at) return;
      run.shown = run.lesson.at;
      speak(run);
      run.observer.onStep(run.shown);
      /* Scoring is the end of the lesson, whether or not the player stays to press the last button. */
      if (isLast(run)) { markTutorialSeen(); run.observer.onEnd('finished') }
    },
  };
}
