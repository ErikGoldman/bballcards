/* The hand: a fan of cards, one lasting element each so they can move, and every way of pointing at one.
   It reports which card is highlighted, held, played or refused, and is told what is in the hand. */
import { CARDS, type CardId } from '../engine/rules.ts';
import type { Game, PlayCheck } from '../engine/game.ts';
import { cardFace, lookNotes, nowLine } from './cardFace.ts';
import { cardIndexAt, listenForCards } from './cardInput.ts';
import { shake } from './dom.ts';
import { fanOut, type CardPose } from './fan.ts';
import { placesBefore, type HeldCards } from './handChange.ts';
import { RESTING, type Hold, type PickUp } from './pickUp.ts';
import type { Box } from './popupPlace.ts';
import { possessionInPlay, previewCard } from './preview.ts';

export interface HandHooks {
  /* false while the game is busy, when the hand does not respond */
  ready(): boolean;
  /* whether the player may play a card, and why not */
  check(i: number): PlayCheck;
  /* true for a card the player is being asked to play, which then stands out */
  wants(i: number): boolean;
  onPlay(i: number): void;
  /* The player tried to pick up a card they cannot play. The card itself has already shaken its head. */
  onRefused(i: number): void;
  /* the card to preview: held, under the mouse, focused, or refused by touch; -1 for none */
  onHighlight(i: number): void;
  onHold(hold: Hold | null): void;
}

export interface Hand {
  render(game: Game): void;
  /* Takes away the cards that have left the hand, at once. The next render deals the new ones. */
  removeSpent(game: Game): void;
  /* Where a card stands on screen when raised, whether or not it is there yet. */
  raisedBox(i: number): Box;
}

/* slot > hit area + stand > card. The hit area keeps the card's place in the fan while the stand carries the card up. */
interface HeldCard { id: CardId; slot: HTMLElement; hit: HTMLElement; stand: HTMLElement; card: HTMLButtonElement }

function buildCard(id: CardId): HeldCard {
  const slot = document.createElement('div');
  slot.className = 'slot';
  slot.innerHTML = '<div class="hit"></div><div class="stand"><button class="card"></button></div>';
  const part = <E extends HTMLElement>(selector: string) => slot.querySelector<E>(selector)!;
  return { id, slot, hit: part('.hit'), stand: part('.stand'), card: part<HTMLButtonElement>('.card') };
}

/* Leaves an element alone when nothing changed, so an entrance animation inside does not start over. */
const lastHTML = new WeakMap<HTMLElement, string>();
function setHTML(el: HTMLElement, html: string) { if (lastHTML.get(el) !== html) { lastHTML.set(el, html); el.innerHTML = html } }
const setPose = (el: HTMLElement, pose: CardPose, scale: number) => {
  el.style.transform = 'translate(' + pose.x.toFixed(1) + 'px,' + pose.y.toFixed(1) + 'px) rotate(' + pose.angle.toFixed(2) + 'deg) scale(' + scale + ')';
};

function printCard({ id, card }: HeldCard, game: Game, i: number, check: PlayCheck) {
  const preview = previewCard(game, i), effect = game.effectOf(id);
  const outcome = check.ok ? [...lookNotes(effect), 'Now: ' + nowLine(preview!), ...preview!.warnings] : ['Cannot be played: ' + check.reason];
  card.classList.toggle('off', !check.ok);
  card.setAttribute('aria-disabled', String(!check.ok));
  card.setAttribute('aria-label', CARDS[id].name + '. ' + CARDS[id].text + ' ' + outcome.join('. ') + '.');
  setHTML(card, cardFace(id, { effect, check }));
}

const DEAL = { duration: 320, stagger: 55 }, LEAVE = 260;

export function createHand(el: HTMLElement, court: HTMLElement, reducedMotion: boolean, hooks: HandHooks): Hand {
  let cards: HeldCard[] = [], shown: HeldCards = { deal: '', plays: 0, ids: [] };
  let hovered = -1, focused = -1, pickUp: PickUp = RESTING;
  /* the card the player last sent off, until the hand has caught up with it */
  let played: Hold | null = null;

  const hold = () => pickUp.at === 'held' ? pickUp : null;
  /* A dragged or carried card has left the fan, so only a faded copy marks its place. */
  const isAway = (h: Hold | null) => h?.way === 'dragged' || h?.way === 'carried';
  function highlighted() {
    if (pickUp.at === 'held') return pickUp.i;
    if (hovered >= 0) return hovered;
    return focused < 0 && pickUp.at === 'refused' ? pickUp.i : focused;
  }
  function showHighlight() { layOut(); hooks.onHighlight(highlighted()) }

  /* The stylesheet's, since it goes with the size of the cards in each tier. */
  const restScale = () => parseFloat(getComputedStyle(el).getPropertyValue('--rest-scale'));
  function fanWith(raised: number) {
    const { offsetWidth: cardWidth, offsetHeight: cardHeight } = cards[0].stand;
    return fanOut(cards.length, raised, { width: el.clientWidth, cardWidth, cardHeight, restScale: restScale() });
  }
  /* Worked out rather than measured, since the card may still be on its way up, or carried off. */
  function raisedBox(i: number): Box {
    const { shown } = fanWith(i)[i], { offsetTop, offsetWidth: width, offsetHeight: height } = cards[i].stand, hand = el.getBoundingClientRect();
    return { left: hand.left + hand.width / 2 + shown.x - width / 2, top: hand.top + offsetTop + shown.y, width, height };
  }
  function layOut() {
    if (!cards.length) return;
    const raised = isAway(hold()) ? -1 : highlighted(), atRest = restScale();
    fanWith(raised).forEach((place, i) => {
      const { slot, hit, stand } = cards[i];
      slot.classList.toggle('raised', i === raised);
      slot.style.zIndex = String(i === raised ? cards.length : i);
      setPose(hit, place.hit, atRest);
      setPose(stand, place.shown, i === raised ? 1 : atRest);
    });
  }

  function deal(held: HeldCard, order: number) {
    el.append(held.slot);
    if (reducedMotion) return;
    held.slot.animate([{ opacity: 0, transform: 'translate(40vw,60%) rotate(18deg)' }, { opacity: 1, transform: 'none' }],
      { duration: DEAL.duration, delay: order * DEAL.stagger, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
  }
  /* A card that was carried out of the hand is already gone from it, so only one played from the hand is seen leaving. */
  function leave(held: HeldCard, toCourt: boolean, carried: boolean) {
    if (reducedMotion || carried) { held.slot.remove(); return }
    held.slot.classList.add('leaving'); held.slot.inert = true;
    held.slot.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: toCourt ? 'translateY(-70%)' : 'translate(-6vw,55%)' }],
      { duration: LEAVE, easing: 'ease-in', fill: 'forwards' }).onfinish = () => held.slot.remove();
  }

  /* Playing a card from the keyboard should not lose the player's place in the hand. */
  function focusNear(place: number) { cards[Math.min(place, cards.length - 1)]?.card.focus({ preventScroll: true }) }

  /* As soon as the cards change, or focus and the pointer would find a card by the place it used to have. */
  function numberCards() { cards.forEach(({ card }, i) => { card.dataset.i = String(i) }) }

  /* Brings the cards on screen in line with the hand. Returns the drawn cards still missing from it. */
  function removeSpent(game: Game): CardId[] {
    const p = possessionInPlay(game);
    const now: HeldCards = p ? { deal: game.state.possNo + ':' + p.beat, plays: p.played, ids: p.hand } : { deal: '', plays: 0, ids: [] };
    const kept = placesBefore(shown, now, played && played.i).filter(place => place !== null);
    cards.forEach((held, i) => { if (!kept.includes(i)) leave(held, played?.i === i, played?.i === i && isAway(played)) });
    cards = kept.map(place => cards[place]);
    numberCards();
    shown = { ...now, ids: now.ids.slice(0, cards.length) };
    played = null;
    return now.ids.slice(cards.length);
  }

  el.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') { hovered = cardIndexAt(e.target); showHighlight() } });
  el.addEventListener('pointerleave', () => { hovered = -1; showHighlight() });
  /* Clicking a card focuses it too, but only focus the player can see should raise it. */
  el.addEventListener('focusin', e => { if ((e.target as HTMLElement).matches(':focus-visible')) { focused = cardIndexAt(e.target); showHighlight() } });
  el.addEventListener('focusout', () => { focused = -1; showHighlight() });
  const input = listenForCards(el, court, {
    ready: hooks.ready,
    playable: i => hooks.check(i).ok,
    onChange(state) {
      pickUp = state;
      cards.forEach(({ card }, i) => {
        const held = hold()?.i === i;
        card.classList.toggle('held', held); card.classList.toggle('away', held && isAway(hold()));
        card.setAttribute('aria-pressed', String(held));
      });
      hooks.onHold(hold()); showHighlight();
    },
    onPlay(how) { played = how; hooks.onPlay(how.i) },
    onRefuse(i) {
      shake(cards[i].card, reducedMotion);
      hooks.onRefused(i);
    },
  });
  new ResizeObserver(layOut).observe(el);

  return {
    raisedBox,
    render(game) {
      const drawn = removeSpent(game).map(buildCard);
      drawn.forEach(deal);
      cards.push(...drawn);
      numberCards();
      shown = { ...shown, ids: cards.map(c => c.id) };
      cards.forEach((held, i) => { printCard(held, game, i, hooks.check(i)); held.slot.classList.toggle('wanted', hooks.wants(i)) });
      layOut();
    },
    removeSpent(game) {
      const keyedFrom = played?.way === 'keyed' ? played.i : -1;
      input.reset(); hovered = focused = -1;
      removeSpent(game);
      if (keyedFrom >= 0) focusNear(keyedFrom);
      showHighlight();
    },
  };
}
