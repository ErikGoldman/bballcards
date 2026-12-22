/* The hand: the cards on screen and every way of pointing at, selecting and dragging one.
   It holds no selection of its own; it reports what the player did and is told what to show. */
import { CARDS, type CardId } from '../engine/rules.ts';
import type { Game } from '../engine/game.ts';
import { cardFace, shortNowLine } from './cardFace.ts';
import { esc } from './dom.ts';
import { cardIndexAt, enableCardDrag } from './drag.ts';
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
}

function cardHTML(game: Game, id: CardId, i: number, selected: boolean) {
  const c = CARDS[id], check = game.canPlay(i), preview = previewCard(game, i); let cls = 'card', footer = '';
  if (!check.ok) { cls += ' off'; footer = '<span class="why' + (check.byLook ? ' rd' : '') + '">' + esc(check.reason) + '</span>' }
  else if (preview) footer = '<span class="now">Now: <b>' + shortNowLine(preview) + '</b></span>';
  if (selected) cls += ' sel';
  const card = '<button class="' + cls + '" data-i="' + i + '" aria-label="' + esc(c.name + '. ' + c.text) + '">' + cardFace(id, footer, { effect: game.effectOf(id), check }) + '</button>';
  return '<div class="slot">' + card + (selected && check.ok ? playButton(id, i) : '') + '</div>';
}
/* Beside the card in its slot, not inside it: a button cannot hold another button. */
const playButton = (id: CardId, i: number) => '<button class="play" data-play="' + i + '" aria-label="Play ' + esc(CARDS[id].name) + '">' + IC.play + 'Play</button>';

export function createHand(el: HTMLElement, hooks: HandHooks): Hand {
  /* Touch has no hover: a tap selects, and the selection drives the preview and offers the Play button instead. */
  el.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') hooks.onHover(cardIndexAt(e.target)) });
  el.addEventListener('pointerleave', () => hooks.onHover(-1));
  /* The court is shown as the target, but dropping anywhere above the hand plays the card, as in most card games:
     on a phone the shot meter lies between the two. Back over the hand or below it cancels. */
  const aboveHand = (_x: number, y: number) => y < el.getBoundingClientRect().top;
  enableCardDrag(el, {
    canDrag: hooks.canDrag,
    isDropTarget: aboveHand,
    onStart: hooks.onDrag,
    onArmed: hooks.onArmed,
    onEnd: (i, dropped) => { hooks.onArmed(false); hooks.onDrag(-1); if (dropped) hooks.onPlay(i) },
  });

  return {
    render(game, selected) {
      const p = possessionInPlay(game), scrolled = el.scrollLeft;
      if (!p) { el.innerHTML = ''; return }
      el.innerHTML = p.hand.map((id, i) => cardHTML(game, id, i, i === selected)).join(''); el.scrollLeft = scrolled;
      el.querySelectorAll<HTMLElement>('.card').forEach(b => b.onclick = () => hooks.onTap(+b.dataset.i!));
      el.querySelectorAll<HTMLElement>('.play').forEach(b => b.onclick = () => hooks.onPlay(+b.dataset.play!));
    },
  };
}
