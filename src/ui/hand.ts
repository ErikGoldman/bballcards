/* The hand: a fan of cards, one lasting element each so they can move, and every way of pointing at one.
   It holds no selection of its own; it reports what the player did and is told what to show. */
import { CARDS, type CardId } from '../engine/rules.ts';
import type { Game } from '../engine/game.ts';
import { cardFace, shortNowLine } from './cardFace.ts';
import { esc } from './dom.ts';
import { cardIndexAt, enableCardDrag } from './drag.ts';
import { fanOut, REST_SCALE, type CardPose } from './fan.ts';
import { placesBefore, type HeldCards } from './handChange.ts';
import { IC } from './icons.ts';
import { possessionInPlay, previewCard } from './preview.ts';

export interface HandHooks {
  canDrag(i: number): boolean;
  onTap(i: number): void;
  onPlay(i: number): void;
  /* the card under the mouse, -1 for none; touch has no hover and never reports one */
  onHover(i: number): void;
  /* the card being dragged, -1 when the drag ends */
  onDrag(i: number): void;
  /* whether letting go now would play the dragged card */
  onArmed(armed: boolean): void;
}

export interface Hand {
  /* selected is a hand index, -1 for none */
  render(game: Game, selected: number): void;
  /* Takes away the cards that have left the hand, at once. The next render deals the new ones. */
  removeSpent(game: Game): void;
}

/* slot > hit area + stand > card + anything attached to it. The hit area keeps the card's place in the fan
   while the stand carries the card up, and attachments ride on the stand so the card does not clip them. */
interface HeldCard { id: CardId; slot: HTMLElement; hit: HTMLElement; stand: HTMLElement; card: HTMLButtonElement; extras: HTMLElement }

function buildCard(id: CardId): HeldCard {
  const slot = document.createElement('div');
  slot.className = 'slot';
  slot.innerHTML = '<div class="hit"></div><div class="stand"><button class="card" aria-label="' + esc(CARDS[id].name + '. ' + CARDS[id].text) + '"></button><div class="extras"></div></div>';
  const part = <E extends HTMLElement>(selector: string) => slot.querySelector<E>(selector)!;
  return { id, slot, hit: part('.hit'), stand: part('.stand'), card: part<HTMLButtonElement>('.card'), extras: part('.extras') };
}

/* Leaves an element alone when nothing changed, so an entrance animation inside does not start over. */
const lastHTML = new WeakMap<HTMLElement, string>();
function setHTML(el: HTMLElement, html: string) { if (lastHTML.get(el) !== html) { lastHTML.set(el, html); el.innerHTML = html } }
const setPose = (el: HTMLElement, pose: CardPose, scale: number) => {
  el.style.transform = 'translate(' + pose.x.toFixed(1) + 'px,' + pose.y.toFixed(1) + 'px) rotate(' + pose.angle.toFixed(2) + 'deg) scale(' + scale + ')';
};

const playButton = (id: CardId) => '<button class="play" aria-label="Play ' + esc(CARDS[id].name) + '">' + IC.play + 'Play</button>';

function printCard(held: HeldCard, game: Game, i: number, selected: boolean) {
  const { id, card } = held, check = game.canPlay(i), preview = previewCard(game, i);
  const footer = !check.ok ? '<span class="why' + (check.byLook ? ' rd' : '') + '">' + esc(check.reason) + '</span>'
    : preview ? '<span class="now">Now: <b>' + shortNowLine(preview) + '</b></span>' : '';
  card.dataset.i = String(i);
  card.classList.toggle('off', !check.ok);
  card.classList.toggle('sel', selected);
  setHTML(card, cardFace(id, footer, { effect: game.effectOf(id), check }));
  setHTML(held.extras, selected && check.ok ? playButton(id) : '');
}

const DEAL = { duration: 320, stagger: 55 }, LEAVE = 260;

export function createHand(el: HTMLElement, reducedMotion: boolean, hooks: HandHooks): Hand {
  let cards: HeldCard[] = [], shown: HeldCards = { deal: '', plays: 0, ids: [] }, selected = -1, hovered = -1;
  /* the card the player last sent off, until the hand has caught up with it */
  let played: { i: number; dropped: boolean } | null = null;

  function play(i: number, dropped: boolean) { played = { i, dropped }; hooks.onPlay(i) }
  function hover(i: number) { if (i !== hovered) { hovered = i; layOut() } hooks.onHover(i) }

  function layOut() {
    if (!cards.length) return;
    const raised = hovered >= 0 ? hovered : selected, { offsetWidth: cardWidth, offsetHeight: cardHeight } = cards[0].stand;
    fanOut(cards.length, raised, { width: el.clientWidth, cardWidth, cardHeight }).forEach((place, i) => {
      const { slot, hit, stand } = cards[i];
      slot.classList.toggle('raised', i === raised);
      slot.style.zIndex = String(i === raised ? cards.length : i);
      setPose(hit, place.hit, REST_SCALE);
      setPose(stand, place.shown, i === raised ? 1 : REST_SCALE);
    });
  }

  function deal(held: HeldCard, order: number) {
    el.append(held.slot);
    if (reducedMotion) return;
    held.slot.animate([{ opacity: 0, transform: 'translate(40vw,60%) rotate(18deg)' }, { opacity: 1, transform: 'none' }],
      { duration: DEAL.duration, delay: order * DEAL.stagger, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
  }
  /* A dropped card was already carried out of the hand, so only a card played from the hand is seen leaving it. */
  function leave(held: HeldCard, toCourt: boolean, carried: boolean) {
    if (reducedMotion || carried) { held.slot.remove(); return }
    held.slot.classList.add('leaving');
    held.slot.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: toCourt ? 'translateY(-70%)' : 'translate(-6vw,55%)' }],
      { duration: LEAVE, easing: 'ease-in', fill: 'forwards' }).onfinish = () => held.slot.remove();
  }

  /* Brings the cards on screen in line with the hand. Returns the drawn cards still missing from it. */
  function removeSpent(game: Game): CardId[] {
    const p = possessionInPlay(game);
    const now: HeldCards = p ? { deal: game.state.possNo + ':' + p.beat, plays: p.played, ids: p.hand } : { deal: '', plays: 0, ids: [] };
    const kept = placesBefore(shown, now, played && played.i).filter(place => place !== null);
    cards.forEach((held, i) => { if (!kept.includes(i)) leave(held, played?.i === i, !!played?.dropped && played.i === i) });
    cards = kept.map(place => cards[place]);
    shown = { ...now, ids: now.ids.slice(0, cards.length) };
    played = null;
    return now.ids.slice(cards.length);
  }

  el.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') hover(cardIndexAt(e.target)) });
  el.addEventListener('pointerleave', () => hover(-1));
  el.addEventListener('click', e => {
    const i = cardIndexAt(e.target); if (i < 0) return;
    if ((e.target as HTMLElement).closest('.play')) play(i, false); else hooks.onTap(i);
  });
  /* The court is shown as the target, but dropping anywhere above the hand plays the card, as in most card games:
     on a phone the shot meter lies between the two. Back over the hand or below it cancels. */
  const aboveHand = (_x: number, y: number) => y < el.getBoundingClientRect().top;
  enableCardDrag(el, {
    canDrag: hooks.canDrag,
    isDropTarget: aboveHand,
    onStart: hooks.onDrag,
    onArmed: hooks.onArmed,
    onEnd: (i, dropped) => { hooks.onArmed(false); hooks.onDrag(-1); if (dropped) play(i, true) },
  });
  new ResizeObserver(layOut).observe(el);

  return {
    render(game, nowSelected) {
      const drawn = removeSpent(game).map(buildCard);
      drawn.forEach(deal);
      cards.push(...drawn);
      shown = { ...shown, ids: cards.map(c => c.id) };
      selected = nowSelected;
      cards.forEach((held, i) => printCard(held, game, i, i === selected));
      layOut();
    },
    removeSpent(game) { selected = hovered = -1; removeSpent(game); layOut() },
  };
}
