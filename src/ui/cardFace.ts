/* What is printed on a card, and how this beat's look changes it. */
import { CARDS, type CardId, type Token } from '../engine/rules.ts';
import type { Effect, PlayCheck } from '../engine/game.ts';
import { cardArt } from './art.ts';
import { esc } from './dom.ts';
import { IC } from './icons.ts';
import type { CardPreview, Change } from './preview.ts';

const CONNECTORS = { then: '<i class="cn" aria-label="then">&rarr;</i>', or: '<i class="cn">or</i>' };
/* A card in the hand, as this beat's look leaves it. Example cards have none and show what is printed. */
export interface Live { effect: Effect; check: PlayCheck }
/* A printed value the look has overruled: the old one crossed out, the new one in the look's colour. */
const overruled = (printed: string, now: string) => '<s>' + printed + '</s><b class="rd">' + now + '</b>';
const walledOff = (icon: Token[0], live: Live | null) => icon === 'in' && !!live && !live.check.ok && !!live.check.byLook;
function chipLabel([, label, role]: Token, live: Live | null) {
  const e = live?.effect;
  if (e && role === 'gain' && e.lost) return overruled('+' + (e.gain + e.lost), '+' + e.gain);
  return label ? '<b>' + esc(label) + '</b>' : '';
}
/* The chip's class is its icon's name, which is what colours it by resource. */
const chip = (token: Token, title: string, live: Live | null) =>
  '<span class="tk ' + token[0] + (walledOff(token[0], live) ? ' walled' : '') + '" title="' + title + '">' + IC[token[0]] + chipLabel(token, live) + '</span>';
/* Body Up's extra Space is owed whichever way Drive is paid for, so it gets a line of its own. */
const lookSurcharge = (live: Live | null) => live?.effect.spendUp ? '<span class="fxl"><span class="tk sep rd">' + IC.sep + '<b>-' + live.effect.spendUp + ' more</b></span></span>' : '';
function fxTokens(id: CardId, live: Live | null) {
  const c = CARDS[id], title = esc(c.text);
  return c.tok.map(line => '<span class="fxl">' + line.map(part => typeof part === 'string' ? CONNECTORS[part] : chip(part, title, live)).join('') + '</span>').join('') + lookSurcharge(live);
}
function costBadge(printed: number, live: Live | null) {
  const cost = live ? live.effect.cost : printed, up = live?.effect.costUp ?? 0;
  return '<span class="cost' + (up ? ' rd' : cost ? '' : ' free') + '" title="Energy cost">' + IC.mom + (up ? overruled(String(cost - up), String(cost)) : cost) + '</span>';
}

/* footer is HTML */
export function cardFace(id: CardId, footer: string, live: Live | null): string {
  const c = CARDS[id];
  return cardArt(id) + costBadge(c.cost, live) +
    '<h3>' + esc(c.name) + '</h3><span class="body"><span class="fx">' + fxTokens(id, live) + '</span><p>' + esc(c.text) + '</p><span class="ft">' + footer + '</span></span>';
}

/* A card to look at, outside the hand: its printed cost, nothing live, not playable. */
const exampleCard = (id: CardId) => '<span class="card example" role="img" aria-label="' + esc(CARDS[id].name + '. ' + CARDS[id].text) + '">' + cardFace(id, '', null) + '</span>';
export const exampleCards = (...ids: CardId[]) => '<div class="tut-cards">' + ids.map(exampleCard).join('') + '</div>';

const inWords = (preview: CardPreview, leftOut: Change['kind'][]) =>
  preview.changes.filter(c => !leftOut.includes(c.kind)).map(c => c.text).join(', ') || 'nothing';
/* What the card would do right now, in words. The cost is left out: the card already shows it. */
export const nowLine = (preview: CardPreview) => inWords(preview, ['energy']);
/* For the card itself, which has no room on a phone for what the shot meter previews anyway. */
export const shortNowLine = (preview: CardPreview) => inWords(preview, ['energy', 'max', 'shot']);
