/* A guided tour: each step spotlights one part of the screen and explains it in a box beside it. */

import type { TutorialObserver, TutorialOutcome } from './tutorialObserver.ts';

export interface TutorialStep {
  /* what to spotlight: an element's selector, or the area itself when it is not one element */
  target: string | (() => DOMRect);
  title: string;
  /* trusted HTML */
  body: string;
  /* Sets the screen up to show what the step describes, and returns how to put it back. */
  stage?: () => () => void;
}

const SEEN_KEY = 'isoNight.tutorialSeen';
const MARGIN = 8, GAP = 12, SPOT_PAD = 6;

/* localStorage throws in some sandboxed frames; there the tutorial simply runs on every visit. */
export function tutorialSeen(): boolean {
  try { return localStorage.getItem(SEEN_KEY) === '1' } catch { return false }
}
function markTutorialSeen() {
  try { localStorage.setItem(SEEN_KEY, '1') } catch { /* nothing to remember it in */ }
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function buildOverlay(): HTMLElement {
  const overlay = document.createElement('div');
  overlay.className = 'tut';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'tut-title');
  overlay.innerHTML = '<div class="tut-spot"></div><div class="tut-box"><small class="tut-count"></small><h2 id="tut-title"></h2><div class="tut-body"></div>' +
    '<div class="tut-row"><button class="tut-skip">Skip tutorial</button><button class="big go tut-next"></button></div></div>';
  return overlay;
}

function spotlight(spot: HTMLElement, target: DOMRect) {
  Object.assign(spot.style, {
    left: target.left - SPOT_PAD + 'px', top: target.top - SPOT_PAD + 'px',
    width: target.width + 2 * SPOT_PAD + 'px', height: target.height + 2 * SPOT_PAD + 'px',
  });
}

interface Spot { left: number; top: number }
const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/* The first side of the target where the whole box fits on screen. If none does, the side with the most
   room, pulled back on screen: the box then covers part of the target, which beats covering the text. */
function placeBeside(box: HTMLElement, target: DOMRect) {
  const size = box.getBoundingClientRect(), reach = SPOT_PAD + GAP;
  const centredX = target.left + target.width / 2 - size.width / 2, centredY = target.top + target.height / 2 - size.height / 2;
  const onScreen = (s: Spot): Spot => ({
    left: clamp(s.left, MARGIN, innerWidth - size.width - MARGIN), top: clamp(s.top, MARGIN, innerHeight - size.height - MARGIN) });
  const sides: Spot[] = [
    { left: centredX, top: target.bottom + reach },
    { left: centredX, top: target.top - reach - size.height },
    { left: target.right + reach, top: centredY },
    { left: target.left - reach - size.width, top: centredY },
  ].map(onScreen);
  const lit = new DOMRect(target.left - SPOT_PAD, target.top - SPOT_PAD, target.width + 2 * SPOT_PAD, target.height + 2 * SPOT_PAD);
  const clear = sides.find(s => !overlaps(new DOMRect(s.left, s.top, size.width, size.height), lit));
  const roomBelow = innerHeight - target.bottom, roomAbove = target.top;
  const spot = clear ?? (roomBelow >= roomAbove ? sides[0] : sides[1]);
  box.style.left = spot.left + 'px';
  box.style.top = spot.top + 'px';
}

export function runTutorial(steps: TutorialStep[], observer: TutorialObserver): void {
  if (document.querySelector('.tut')) return;
  const overlay = buildOverlay();
  const part = <E extends HTMLElement = HTMLElement>(cls: string) => overlay.querySelector<E>(cls)!;
  const spot = part('.tut-spot'), box = part('.tut-box'), next = part<HTMLButtonElement>('.tut-next');
  let at = 0, unstage = () => {};

  function targetArea() {
    const target = steps[at].target;
    return typeof target === 'string' ? document.querySelector(target)?.getBoundingClientRect() : target();
  }
  function layout() {
    const target = targetArea();
    /* A target that is not on screen leaves the box centred with nothing spotlit. */
    const visible = !!target && target.width > 0;
    spot.hidden = !visible;
    if (visible) { spotlight(spot, target); placeBeside(box, target) }
    else placeBeside(box, new DOMRect(innerWidth / 2, innerHeight / 2, 0, 0));
  }
  function show(index: number) {
    at = index;
    const step = steps[at];
    unstage(); unstage = step.stage?.() ?? (() => {});
    part('.tut-count').textContent = (at + 1) + ' / ' + steps.length;
    part('#tut-title').textContent = step.title;
    part('.tut-body').innerHTML = step.body;
    next.textContent = at === steps.length - 1 ? 'Got it' : 'Next';
    layout();
    next.focus({ preventScroll: true });
    observer.onStep(at);
  }
  function end(outcome: TutorialOutcome) {
    removeEventListener('resize', layout);
    removeEventListener('keydown', skipOnEscape, true);
    overlay.remove();
    unstage();
    markTutorialSeen();
    observer.onEnd(outcome);
  }
  function skipOnEscape(e: KeyboardEvent) { if (e.key === 'Escape') { e.stopPropagation(); end('skipped') } }

  next.onclick = () => at === steps.length - 1 ? end('finished') : show(at + 1);
  part('.tut-skip').onclick = () => end('skipped');
  addEventListener('resize', layout);
  addEventListener('keydown', skipOnEscape, true);
  document.body.append(overlay);
  show(0);
}
