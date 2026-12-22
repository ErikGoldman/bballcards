/* The part of the stage the players can use. */
import type { Box } from './popupPlace.ts';

/* How far down the stage the players' feet are: low, to leave room for labels over their heads. */
export const FEET_Y = .85;
/* the rings round their feet */
const RING = .05;

export interface StageArea {
  stage: HTMLElement;
  /* a panel that covers the right of the stage at some sizes; the players are kept clear of it */
  panel: HTMLElement;
}

/* How much of the stage, from its left edge, the panel leaves free. */
export function freeWidth({ stage, panel }: StageArea): number {
  const s = stage.getBoundingClientRect(), p = panel.getBoundingClientRect();
  const covers = p.width > 0 && p.top < s.bottom && p.bottom > s.top;
  return Math.max(1, covers ? p.left - s.left : s.width);
}
/* Where the players and their labels can be: everything down to their feet. */
export function playersArea(stage: HTMLElement): Box {
  const { left, top, width, height } = stage.getBoundingClientRect();
  return { left, top, width, height: height * (FEET_Y + RING) };
}
export function onResize({ stage, panel }: StageArea, fit: () => void) {
  const watcher = new ResizeObserver(fit); watcher.observe(stage); watcher.observe(panel); fit();
}
