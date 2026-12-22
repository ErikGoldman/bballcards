/* Drag a card out of the hand to play it. Works for mouse and touch through pointer events. */

export interface DragHooks {
  canDrag(i: number): boolean;
  /* true when releasing at this point should play the card */
  isDropTarget(x: number, y: number): boolean;
  onStart(i: number): void;
  onArmed(armed: boolean): void;
  onEnd(i: number, dropped: boolean): void;
}

/* Anywhere in its slot counts, since a raised card has moved off part of its place in the hand. */
const cardAt = (target: EventTarget | null) => (target as HTMLElement | null)?.closest('.slot')?.querySelector<HTMLElement>('.card[data-i]') ?? null;
const indexOf = (card: HTMLElement) => +card.dataset.i!;

export function cardIndexAt(target: EventTarget | null): number {
  const card = cardAt(target);
  return card ? indexOf(card) : -1;
}

/* Below this many pixels a press is a tap, which selects the card as a click does. */
const THRESHOLD = 8;

interface Press { i: number; card: HTMLElement; id: number; x0: number; y0: number }
interface Drag extends Press { ghost: HTMLElement; dx: number; dy: number; armed: boolean }

/* Listens on the hand itself, so it keeps working when the cards inside are re-rendered.
   Cards are found by their data-i attribute. */
export function enableCardDrag(hand: HTMLElement, hooks: DragHooks): void {
  let press: Press | null = null, drag: Drag | null = null, swallowClick = false;

  hand.addEventListener('pointerdown', e => {
    swallowClick = false;
    const card = cardAt(e.target);
    if (!card || e.button !== 0 || drag) return;
    press = { i: indexOf(card), card, id: e.pointerId, x0: e.clientX, y0: e.clientY };
  });
  hand.addEventListener('pointermove', e => {
    if (!press || e.pointerId !== press.id) return;
    if (!drag) {
      if (Math.hypot(e.clientX - press.x0, e.clientY - press.y0) < THRESHOLD || !hooks.canDrag(press.i)) return;
      drag = beginDrag(press);
    }
    moveGhost(drag, e.clientX, e.clientY);
    const armed = hooks.isDropTarget(e.clientX, e.clientY);
    if (armed !== drag.armed) { drag.armed = armed; drag.ghost.classList.toggle('armed', armed); hooks.onArmed(armed) }
  });
  const finish = (e: PointerEvent, cancelled: boolean) => {
    if (!press || e.pointerId !== press.id) return;
    if (drag) {
      const dropped = !cancelled && hooks.isDropTarget(e.clientX, e.clientY);
      endDrag(drag);
      swallowClick = true;
      hooks.onEnd(drag.i, dropped);
    }
    press = drag = null;
  };
  hand.addEventListener('pointerup', e => finish(e, false));
  hand.addEventListener('pointercancel', e => finish(e, true));
  /* A drag that ends on its own card would otherwise also click it. Capture runs before the card's handler. */
  hand.addEventListener('click', e => { if (swallowClick) { swallowClick = false; e.stopPropagation(); e.preventDefault() } }, true);

  function beginDrag(p: Press): Drag {
    /* A card in the fan is turned and scaled, so its box on screen gives only its centre. */
    const r = p.card.getBoundingClientRect(), { offsetWidth: width, offsetHeight: height } = p.card, ghost = p.card.cloneNode(true) as HTMLElement;
    ghost.classList.add('dragging');
    Object.assign(ghost.style, { width: width + 'px', height: height + 'px' });
    document.body.append(ghost);
    p.card.setPointerCapture(p.id);
    p.card.classList.add('held');
    hooks.onStart(p.i);
    return { ...p, ghost, dx: p.x0 - (r.left + r.right - width) / 2, dy: p.y0 - (r.top + r.bottom - height) / 2, armed: false };
  }
  function moveGhost(d: Drag, x: number, y: number) {
    d.ghost.style.transform = 'translate(' + (x - d.dx) + 'px,' + (y - d.dy) + 'px)';
  }
  function endDrag(d: Drag) {
    d.ghost.remove();
    d.card.classList.remove('held');
    if (d.card.hasPointerCapture(d.id)) d.card.releasePointerCapture(d.id);
  }
}
