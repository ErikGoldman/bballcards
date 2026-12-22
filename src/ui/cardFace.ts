/* What is printed on a card, and how this beat's look changes it. */
import { CARDS, type CardId, type Token } from '../engine/rules.ts';
import type { Effect, PlayCheck } from '../engine/game.ts';
import { cardArt } from './art.ts';
import { esc } from './dom.ts';
import { IC } from './icons.ts';
import type { CardPreview, Change } from './preview.ts';

const CONNECTORS = { then: '<i class="cn" aria-label="then">&rarr;</i>', or: '<i class="cn">or</i>' };
/* A card in the hand, as this beat's look leaves it. */
export interface Live { effect: Effect; check: PlayCheck }
/* A printed value the look has overruled: the old one crossed out, the new one in the look's colour. */
const overruled = (printed: string, now: string) => '<s>' + printed + '</s><b class="rd">' + now + '</b>';
const walledOff = (icon: Token[0], { check }: Live) => icon === 'in' && !check.ok && !!check.byLook;
function chipLabel([, label, role]: Token, { effect: e }: Live) {
  if (role === 'usedUp') return '<s class="used-up" aria-label="remove ' + esc(label) + '">' + esc(label) + '</s>';
  if (role === 'gain' && e.lost) return overruled('+' + (e.gain + e.lost), '+' + e.gain);
  return label ? '<b>' + esc(label) + '</b>' : '';
}
/* The chip's class is its icon's name, which is what colours it by resource. */
const chip = (token: Token, title: string, live: Live) =>
  '<span class="tk ' + token[0] + (walledOff(token[0], live) ? ' walled' : '') + '" title="' + title + '">' + IC[token[0]] + chipLabel(token, live) + '</span>';
/* Body Up's extra Space is owed whichever way Drive is paid for, so it gets a line of its own. */
const lookSurcharge = ({ effect }: Live) => effect.spendUp ? '<span class="fxl"><span class="tk sep rd">' + IC.sep + '<b>-' + effect.spendUp + ' more</b></span></span>' : '';
function fxTokens(id: CardId, live: Live) {
  const c = CARDS[id], title = esc(c.text);
  return c.tok.map(line => '<span class="fxl">' + line.map(part => typeof part === 'string' ? CONNECTORS[part] : chip(part, title, live)).join('') + '</span>').join('') + lookSurcharge(live);
}
function costBadge({ effect: { cost, costUp: up } }: Live) {
  return '<span class="cost' + (up ? ' rd' : cost ? '' : ' free') + '" title="Energy cost">' + IC.mom + (up ? overruled(String(cost - up), String(cost)) : cost) + '</span>';
}

export function cardFace(id: CardId, live: Live): string {
  const c = CARDS[id];
  return cardArt(id) + costBadge(live) +
    '<h3>' + esc(c.name) + '</h3><span class="body"><span class="fx">' + fxTokens(id, live) + '</span><p>' + esc(c.text) + '</p></span>';
}

const LEFT_OUT: Change['kind'][] = ['energy', 'max', 'shot'];
/* What the card would do right now, in words. The cost is on the card already, and the shot is on the court and the meter. */
export const nowLine = (preview: CardPreview) => preview.changes.filter(c => !LEFT_OUT.includes(c.kind)).map(c => c.text).join(', ') || 'nothing';
