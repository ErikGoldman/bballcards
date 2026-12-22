/* What is printed on a card, and how this beat's look changes it. */
import { CARDS, type CardId } from '../engine/rules.ts';
import type { Effect, PlayCheck } from '../engine/game.ts';
import { cardArt } from './art.ts';
import { esc } from './dom.ts';
import { IC } from './icons.ts';
import { markKeywords } from './keywords.ts';
import type { CardPreview, Change } from './preview.ts';

/* A card in the hand, as this beat's look leaves it. */
export interface Live { effect: Effect; check: PlayCheck }

/* What the look does to the card besides its cost, which the cost badge shows. */
export function lookNotes({ lost, spendUp }: Effect): string[] {
  const notes: string[] = [];
  if (lost) notes.push('Sag Off: ' + lost + ' Space lost');
  if (spendUp) notes.push('Body Up: ' + spendUp + ' more Space');
  return notes;
}
/* When the look costs more, the printed cost is crossed out and the new one is in the look's colour. */
function costBadge({ cost, costUp }: Effect) {
  return '<span class="cost' + (costUp ? ' rd' : cost ? '' : ' free') + '" title="Energy cost">' + IC.mom + (costUp ? '<s>' + (cost - costUp) + '</s><b class="rd">' + cost + '</b>' : cost) + '</span>';
}

export function cardFace(id: CardId, { effect, check }: Live): string {
  const { name, text } = CARDS[id], notes = !check.ok && check.byLook ? [check.reason] : lookNotes(effect);
  return cardArt(id) + costBadge(effect) +
    '<h3>' + esc(name) + '</h3><span class="body"><p>' + markKeywords(text) + '</p>' + notes.map(note => '<p class="look-note">' + esc(note) + '</p>').join('') + '</span>';
}

const LEFT_OUT: Change['kind'][] = ['energy', 'max', 'shot'];
/* What the card would do right now, in words, for screen readers. On screen the stats and the shot meter show it. */
export const nowLine = (preview: CardPreview) => preview.changes.filter(c => !LEFT_OUT.includes(c.kind)).map(c => c.text).join(', ') || 'nothing';
