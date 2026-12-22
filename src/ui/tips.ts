/* Explanations on demand: a tip for each stat, and the info line that shows one or the highlighted card's text. */
import { CARDS, T } from '../engine/rules.ts';
import type { Game, Possession } from '../engine/game.ts';
import { nowLine } from './cardFace.ts';
import { esc } from './dom.ts';
import { possessionInPlay, previewCard, type CardPreview } from './preview.ts';

export type TipTopic = 'energy' | 'press' | 'rule' | 'space' | 'offBalance' | 'zone';

const TIPS: Record<TipTopic, (p: Possession) => string> = {
  energy: () => '<b>Energy.</b> You get ' + T.energy + ' each beat to pay for cards.',
  press: () => '<b>Pressure.</b> Bring it down to 0 before the beat ends, or before you shoot. If you do not, you lose half your Space, and with no Space he steals the ball. It resets every beat.',
  rule: p => '<b>' + esc(p.look.name) + '.</b> ' + esc(p.look.rule) + ' This only lasts for the current beat.',
  space: () => '<b>Space.</b> It carries from beat to beat. Every point is +' + T.per + '% on your shot. Drive spends it to move in.',
  offBalance: () => '<b>He is off-balance.</b> Your shot is +' + T.offBalance + '% while it lasts. It stays until a card lets him recover: Drive (moves in for free), Snatch Back (+7 Space) or Spin Move (clears his Pressure).',
  zone: () => '<b>Where you are.</b> Your shot starts at ' + T.base.Arc + '% from the Arc (worth 3), ' + T.base.Mid + '% from Mid and ' + T.base.Paint + '% in the Paint (worth 2), plus ' + T.per + '% per Space. The most a shot can be is ' + T.cap.Arc + '% from the Arc, ' + T.cap.Mid + '% from Mid and ' + T.cap.Paint + '% in the Paint. Position carries between beats.',
};

/* trusted HTML */
export const tipHTML = (topic: TipTopic, p: Possession) => TIPS[topic](p);

/* What the info line is about: a card by its place in the hand, a tip's HTML, or nothing. */
export type InfoSubject = { card: number } | { tip: string } | null;

const warn = (text: string) => ' <span class="warn">' + esc(text) + '.</span>';
const rightNow = (preview: CardPreview) => ' Right now: <b>' + nowLine(preview) + '</b>.' + preview.warnings.map(warn).join('');

export function renderInfoLine(el: HTMLElement, game: Game, subject: InfoSubject): void {
  if (subject && 'tip' in subject) { el.innerHTML = subject.tip; return }
  const p = possessionInPlay(game), id = subject ? p?.hand[subject.card] : undefined;
  if (!subject || !id) { el.innerHTML = ''; return }
  const c = CARDS[id], check = game.canPlay(subject.card), preview = previewCard(game, subject.card);
  el.innerHTML = '<b>' + esc(c.name) + '.</b> ' + esc(c.text) + (check.ok ? '' : warn(check.reason)) + (preview ? rightNow(preview) : '');
}
