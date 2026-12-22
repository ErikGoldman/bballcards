/* Marks the court as where a held card goes, and says how to play it from there. */
import type { Hold, HoldWay } from './pickUp.ts';

const HINTS: Record<HoldWay, { away: string; over: string }> = {
  dragged: { away: 'Drop on the court', over: 'Release to play' },
  carried: { away: 'Click the court to play', over: 'Click to play' },
  tapped: { away: 'Tap the court to play', over: 'Tap the court to play' },
  keyed: { away: 'Enter to play', over: 'Enter to play' },
};

/* The hint is printed by the stylesheet from data-hint. */
export function markCourt(app: HTMLElement, court: HTMLElement, hold: Hold | null): void {
  const armed = !!hold?.overCourt;
  app.classList.toggle('holding', !!hold);
  app.classList.toggle('carrying', hold?.way === 'dragged' || hold?.way === 'carried');
  court.classList.toggle('armed', armed);
  if (hold) court.dataset.hint = HINTS[hold.way][armed ? 'over' : 'away'];
}
