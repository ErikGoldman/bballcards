/* What the popup says: a tip for each stat, and why a card or a button would do nothing. */
import { T } from '../engine/rules.ts';
import type { Game, PlayCheck, Possession } from '../engine/game.ts';
import { esc } from './dom.ts';
import { markKeywords } from './keywords.ts';
import { previewCard } from './preview.ts';

export type TipTopic = 'energy' | 'press' | 'rule' | 'space' | 'offBalance' | 'shot';
/* plain text */
interface Tip { title: string; text: string }

const TIPS: Record<TipTopic, (p: Possession) => Tip> = {
  energy: () => ({ title: 'Energy', text: 'You get ' + T.energy + ' each phase to pay for cards.' }),
  press: () => ({ title: 'Pressure', text: 'Bring it down to 0 before the phase ends or you shoot. Otherwise you lose half your Space, and with no Space the defender steals the ball. The defender brings more each phase.' }),
  rule: p => ({ title: p.look.name, text: p.look.rule + ' This only lasts for the current phase.' }),
  space: () => ({ title: 'Space', text: 'It carries from phase to phase. Every point is +' + T.per + '% on your shot. Drive spends it to move in.' }),
  offBalance: () => ({ title: 'Defender off-balance', text: 'Your shot is +' + T.offBalance + '% while it lasts. It stays until a card removes it: Drive (moves in for free), Snatch Back (+7 Space) or Spin Move (clears all Pressure).' }),
  shot: () => ({ title: 'Your shot', text: 'The chance it goes in if you shoot now. Space and an off-balance defender raise it, and Pressure takes from it. It cannot pass the dotted line, the maximum from where you stand: ' + T.cap.Arc + '% from the Arc (worth 3), ' + T.cap.Mid + '% from Mid and ' + T.cap.Paint + '% in the Paint (worth 2).' }),
};

/* These return trusted HTML. */
export function tipHTML(topic: TipTopic, p: Possession): string {
  const { title, text } = TIPS[topic](p);
  return '<b>' + esc(title) + '.</b> ' + markKeywords(text);
}

const line = (cls: string, text: string) => '<p class="' + cls + '">' + esc(text) + '</p>';
/* What the popup says about a button that will not do anything now. */
export const refusalHTML = (reason: string) => line('pn-why', reason);
/* What is wrong with a card in the hand: why it cannot be played, or which parts of it would be wasted. Empty when nothing is.
   check is whether the player may play it. */
export function cardTroubleHTML(game: Game, i: number, check: PlayCheck): string {
  if (!check.ok) return line('pn-why' + (check.byLook ? ' rd' : ''), check.reason);
  return previewCard(game, i)!.warnings.map(warning => line('pn-warn', warning)).join('');
}
