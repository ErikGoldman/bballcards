/* Where the popup goes. Pure geometry, no DOM. */

export interface Box { left: number; top: number; width: number; height: number }
export type PopupSide = 'above' | 'below' | 'right' | 'left';
export interface PopupPlace {
  left: number;
  top: number;
  side: PopupSide;
  /* how far along its edge the popup points at the anchor */
  pointer: number;
}

const GAP = 9, SCREEN_EDGE = 6;
/* keeps the pointer off the popup's rounded corners */
const CORNER = 16;
/* Hiding what the popup is about is worse than hiding anything else. */
const ANCHOR_WEIGHT = 10;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const span = (startA: number, sizeA: number, startB: number, sizeB: number) => Math.max(0, Math.min(startA + sizeA, startB + sizeB) - Math.max(startA, startB));
const overlap = (a: Box, b: Box) => span(a.left, a.width, b.left, b.width) * span(a.top, a.height, b.top, b.height);

/* The first side, in order of preference, that hides the least of the anchor and of what the popup should keep off. */
export function placePopup(anchor: Box, size: { width: number; height: number }, screen: { width: number; height: number }, keepOff: Box[]): PopupPlace {
  const middleX = anchor.left + anchor.width / 2, middleY = anchor.top + anchor.height / 2;
  const centredX = middleX - size.width / 2, centredY = middleY - size.height / 2;
  const spots: [PopupSide, number, number][] = [
    ['above', centredX, anchor.top - GAP - size.height],
    ['below', centredX, anchor.top + anchor.height + GAP],
    ['right', anchor.left + anchor.width + GAP, centredY],
    ['left', anchor.left - GAP - size.width, centredY],
  ];
  const options = spots.map(([side, x, y]) => {
    const left = clamp(x, SCREEN_EDGE, Math.max(SCREEN_EDGE, screen.width - SCREEN_EDGE - size.width));
    const top = clamp(y, SCREEN_EDGE, Math.max(SCREEN_EDGE, screen.height - SCREEN_EDGE - size.height)), box = { left, top, ...size };
    const pointer = side === 'above' || side === 'below' ? clamp(middleX - left, CORNER, size.width - CORNER) : clamp(middleY - top, CORNER, size.height - CORNER);
    return { place: { left, top, side, pointer }, hidden: ANCHOR_WEIGHT * overlap(box, anchor) + keepOff.reduce((sum, b) => sum + overlap(box, b), 0) };
  });
  return options.reduce((best, option) => option.hidden < best.hidden ? option : best).place;
}
