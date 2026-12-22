/* Placeholder art for the cards and the defender. Each card's art comes from one entry in CARD_ART
   and the portrait from defenderPortrait(), so real images can replace them in one place. */
import type { CardId } from '../engine/rules.ts';
import { IC } from './icons.ts';

/* The colour family of a card's art panel, named for what the card mostly works on. */
type Tone = 'space' | 'offBalance' | 'pressure' | 'move' | 'draw' | 'shot';

interface CardArt { tone: Tone; icon: keyof typeof IC }

const CARD_ART: Record<CardId, CardArt> = {
  crossover: { tone: 'space', icon: 'sep' },
  inout: { tone: 'offBalance', icon: 'offBalance' },
  hesi: { tone: 'space', icon: 'sep' },
  drive: { tone: 'move', icon: 'in' },
  snatch: { tone: 'offBalance', icon: 'offBalanceLeft' },
  spin: { tone: 'pressure', icon: 'press' },
  stepback: { tone: 'move', icon: 'out' },
  backout: { tone: 'pressure', icon: 'out' },
  protect: { tone: 'pressure', icon: 'guard' },
  pump: { tone: 'offBalance', icon: 'offBalance' },
  setshot: { tone: 'shot', icon: 'ball' },
  sizeup: { tone: 'draw', icon: 'draw' },
};

export function cardArt(id: CardId): string {
  const a = CARD_ART[id];
  return '<span class="art tone-' + a.tone + '" aria-hidden="true">' + IC[a.icon] + '</span>';
}

export function defenderPortrait(): string {
  return '<span class="portrait" aria-hidden="true">' + IC.guard + '</span>';
}
