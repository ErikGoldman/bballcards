/* Runs the lesson: the coach who talks the player through it, in the place of the top bar, and reporting how it went.
   The lesson itself is in lesson.ts. */
import { $ } from './dom.ts';
import { createLesson, type Lesson } from './lesson.ts';
import type { Session } from './session.ts';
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

  const onLastStep = ({ lesson, shown }: Run) => shown === lesson.steps.length - 1;
  function reportEnd({ observer }: Run, outcome: TutorialOutcome) { markTutorialSeen(); observer.onEnd(outcome) }
  function leave() {
    run = null;
    coach.hidden = true; app.classList.remove('coaching'); delete app.dataset.about;
    hooks.onLeave();
  }
  /* On the last step the run has already been reported as finished. */
  function skip(current: Run) { if (!onLastStep(current)) reportEnd(current, 'skipped'); leave() }
  /* The button goes away with its step, so from the keyboard the player is taken to what comes next. */
  function readOn(current: Run, fromKeyboard: boolean) {
    if (onLastStep(current)) { leave(); return }
    current.lesson.readOn(); hooks.onReadOn();
    if (fromKeyboard) $('.slot.wanted .card').focus();
  }
  function speak(current: Run) {
    const step = current.lesson.steps[current.lesson.at];
    coach.innerHTML = '<h2>' + step.title + '</h2><p>' + step.body + '</p>' +
      ('button' in step ? '<button class="big go coach-on">' + step.button + '</button>' : '') +
      '<button class="coach-skip">Skip<span> tutorial</span></button>';
    app.dataset.about = step.about.join(' ');
    const on = coach.querySelector<HTMLElement>('.coach-on');
    if (on) { on.onclick = e => readOn(current, e.detail === 0); on.focus({ preventScroll: true }) }
    coach.querySelector<HTMLElement>('.coach-skip')!.onclick = () => skip(current);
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
      if (onLastStep(run)) reportEnd(run, 'finished');
    },
  };
}
