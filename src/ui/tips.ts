/* What the popup says: a tip for each stat, and a note for a card in the hand. */
import { CARDS, T } from '../engine/rules.ts';
import type { Game, PlayCheck, Possession } from '../engine/game.ts';
import { nowLine } from './cardFace.ts';
import { esc } from './dom.ts';
import { previewCard } from './preview.ts';

export type TipTopic = 'energy' | 'press' | 'rule' | 'space' | 'offBalance' | 'shot';

const TIPS: Record<TipTopic, (p: Possession) => string> = {
  energy: () => '<b>Energy.</b> You get ' + T.energy + ' each phase to pay for cards.',
  press: () => '<b>Pressure.</b> Bring it down to 0 before the phase ends, or before you shoot. If you do not, you lose half your Space, and with no Space he steals the ball. He brings more every phase.',
  rule: p => '<b>' + esc(p.look.name) + '.</b> ' + esc(p.look.rule) + ' This only lasts for the current phase.',
  space: () => '<b>Space.</b> It carries from phase to phase. Every point is +' + T.per + '% on your shot. Drive spends it to move in.',
  offBalance: () => '<b>He is off-balance.</b> Your shot is +' + T.offBalance + '% while it lasts. It stays until a card removes it: Drive (moves in for free), Snatch Back (+7 Space) or Spin Move (clears his Pressure).',
  shot: () => '<b>Your shot.</b> The chance it goes in if you shoot now. Space and an off-balance defender raise it, and his Pressure takes from it. It cannot pass the dotted line, the maximum from where you stand: ' + T.cap.Arc + '% from the Arc (worth 3), ' + T.cap.Mid + '% from Mid and ' + T.cap.Paint + '% in the Paint (worth 2).',
};

/* trusted HTML */
export const tipHTML = (topic: TipTopic, p: Possession) => TIPS[topic](p);

const line = (cls: string, text: string) => '<p class="' + cls + '">' + text + '</p>';

const refusal = (reason: string, byLook = false) => line('pn-why' + (byLook ? ' rd' : ''), esc(reason));
/* What the popup says about a button that will not do anything now. */
export const refusalHTML = (reason: string) => refusal(reason);

/* What the popup says about a card in the hand: what it would do now and which parts would be wasted, or why it cannot be played.
   check is whether the player may play it. The card's own text comes first, for sizes where the card has no room for it (.pn-text in the stylesheet). */
export function cardNoteHTML(game: Game, i: number, check: PlayCheck): string {
  const text = line('pn-text', esc(CARDS[game.state.p!.hand[i]].text));
  if (!check.ok) return text + refusal(check.reason, check.byLook);
  const preview = previewCard(game, i)!;
  return text + line('pn-now', 'Now: <b>' + esc(nowLine(preview)) + '</b>') + preview.warnings.map(w => line('pn-warn', esc(w))).join('');
}
