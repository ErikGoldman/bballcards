/* How a trip through the tutorial is reported to whoever is watching. Types only and no DOM,
   so the analytics code and the server's tests can use them under node. */

/* the player's first visit, or the ? button */
export type TutorialOpener = 'firstVisit' | 'helpButton';
export type TutorialOutcome = 'finished' | 'skipped';
/* A step's index is its place in the titles given to ObserveTutorial. */
export interface TutorialObserver {
  onStep(index: number): void;
  onEnd(outcome: TutorialOutcome): void;
}
export type ObserveTutorial = (openedBy: TutorialOpener, stepTitles: string[]) => TutorialObserver;
