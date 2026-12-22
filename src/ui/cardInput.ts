/* Pointer and key events on the page, as picking up and playing cards. The rules are in pickUp.ts. */
import { carryCard, type CarriedCard } from './carriedCard.ts';
import { RESTING, step, type Hold, type PickUp, type PickUpEvent } from './pickUp.ts';

export interface CardInputHooks {
  /* false while the game is busy: presses are then ignored, not refused */
  ready(): boolean;
  playable(i: number): boolean;
  onChange(state: PickUp): void;
  onPlay(hold: Hold): void;
  onRefuse(i: number): void;
}
export interface CardInput {
  /* let go of everything, because the hand is about to change */
  reset(): void;
}

/* Anywhere in its slot counts, since a raised card has moved off part of its place in the hand. */
const cardAt = (target: EventTarget | null) => (target as HTMLElement | null)?.closest?.('.slot')?.querySelector<HTMLElement>('.card[data-i]') ?? null;
const indexOf = (card: HTMLElement) => +card.dataset.i!;

export function cardIndexAt(target: EventTarget | null): number {
  const card = cardAt(target);
  return card ? indexOf(card) : -1;
}

/* Capture and the document, so that a held card gets every click first, wherever it lands. */
export function listenForCards(hand: HTMLElement, court: HTMLElement, hooks: CardInputHooks): CardInput {
  let state: PickUp = RESTING, carried: CarriedCard | null = null;
  let press: { card: HTMLElement; pointerId: number } | null = null;

  /* Whatever lies over the court to be pressed is not the court. */
  const isCourt = (el: Element | null) => !!el && court.contains(el) && !el.closest('button');
  const at = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY, onCourt: isCourt(document.elementFromPoint(e.clientX, e.clientY)) });
  const follows = (s: PickUp) => s.at === 'held' && (s.way === 'dragged' || s.way === 'carried');

  function send(event: PickUpEvent) {
    const before = state, next = step(state, event);
    state = next.state;
    if (carried && !follows(state)) { carried.remove(); carried = null }
    carried?.setArmed(state.at === 'held' && state.overCourt);
    if (state !== before) hooks.onChange(state);
    if (next.play) hooks.onPlay(next.play);
    if (next.refuse !== undefined) hooks.onRefuse(next.refuse);
  }
  /* The copy is made from the pressed card, before the hand is redrawn without it. */
  function sendFrom(e: PointerEvent, event: PickUpEvent) {
    const grip = state.at === 'pressed' ? state : null, card = press?.card;
    if (grip && card && !carried && follows(step(state, event).state)) carried = carryCard(card, grip.x, grip.y);
    send(event);
    carried?.follow(e.clientX, e.clientY);
  }

  hand.addEventListener('pointerdown', e => {
    const card = cardAt(e.target);
    if (!card || e.button !== 0 || press || !hooks.ready()) return;
    press = { card, pointerId: e.pointerId };
    /* Keeps the pointer's events, and the click that follows, on the card however far it moves. */
    card.setPointerCapture(e.pointerId);
    const i = indexOf(card);
    send({ t: 'press', i, by: e.pointerType === 'mouse' ? 'mouse' : 'touch', x: e.clientX, y: e.clientY, playable: hooks.playable(i) });
  });
  document.addEventListener('pointermove', e => {
    if (press ? e.pointerId === press.pointerId : carried) sendFrom(e, { t: 'move', ...at(e) });
  });
  document.addEventListener('pointerup', e => {
    if (e.pointerId !== press?.pointerId) return;
    sendFrom(e, { t: 'release', onCourt: at(e).onCourt });
    press = null;
  });
  document.addEventListener('pointercancel', e => {
    if (e.pointerId !== press?.pointerId) return;
    press = null; send({ t: 'cancel' });
  });
  document.addEventListener('click', e => {
    const i = cardIndexAt(e.target), fromPointer = e.detail > 0;
    if (i >= 0) { if (!fromPointer && hooks.ready()) send({ t: 'activate', i, playable: hooks.playable(i) }); return }
    /* With a card in hand, a click only says where it goes. It must not also press the button under it. */
    if (state.at === 'held') { e.stopPropagation(); e.preventDefault() }
    send({ t: 'click', onCourt: isCourt(e.target as Element) });
  }, true);
  document.addEventListener('contextmenu', e => {
    if (state.at !== 'held') return;
    e.preventDefault(); send({ t: 'cancel' });
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' || e.key === 'Tab') send({ t: 'cancel' });
    /* Holding Enter down repeats the click, which would pick the card up and play it in one go. */
    if (e.key === 'Enter' && e.repeat && cardAt(e.target)) e.preventDefault();
  });

  return { reset() { press = null; send({ t: 'cancel' }) } };
}
