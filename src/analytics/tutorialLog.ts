/* The analytics log of one trip through the tutorial: which steps were shown, when, and how it ended.
   Kept apart from the game logs: a game replays from its entries, and these are not game actions. */
import type { TutorialObserver, TutorialOpener, TutorialOutcome } from '../ui/tutorialObserver.ts';

/* Bump when the shape of TutorialRun changes incompatibly. */
export const TUTORIAL_SCHEMA = 1;

export interface TutorialRun {
  schema: number;
  runId: string;
  sessionId: string;
  clientId: string;
  build: string;
  openedBy: TutorialOpener;
  startedAt: string;
  /* every step's title, shown or not, so a run can be read after the tutorial is rewritten */
  steps: string[];
  /* for each step shown so far, the milliseconds into the run at which it came up */
  shownMs: number[];
  /* null while the run is open, and for good if the player left in the middle of it */
  outcome: TutorialOutcome | null;
  endedMs: number | null;
}

export type TutorialStart = Omit<TutorialRun, 'schema' | 'shownMs' | 'outcome' | 'endedMs'>;
/* Given the whole run as it stands, every time it gets further. */
export type RunSink = (run: TutorialRun) => void;

/* Nothing reaches the sink before the first step is shown, so a tutorial that never opens leaves no run. */
export function recordTutorial(start: TutorialStart, sink: RunSink, clock: () => number = Date.now): TutorialObserver {
  const t0 = clock();
  const run: TutorialRun = { schema: TUTORIAL_SCHEMA, ...start, shownMs: [], outcome: null, endedMs: null };
  const report = () => sink(structuredClone(run));
  return {
    onStep(index) { run.shownMs[index] = clock() - t0; report() },
    onEnd(outcome) { run.outcome = outcome; run.endedMs = clock() - t0; report() },
  };
}
