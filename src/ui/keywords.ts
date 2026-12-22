/* The game's own words, marked the same way wherever they come up in a sentence. */
import { CARDS } from '../engine/rules.ts';
import { esc } from './dom.ts';

/* The class gives a word the colour of what it names. */
const KEYWORDS: Record<string, string[]> = {
  space: ['Space'],
  press: ['Pressure'],
  offBalance: ['off-balance'],
  energy: ['energy'],
  shot: ['shot meter', 'maximum shot percentage', 'maximum shot', 'maximum'],
  card: Object.values(CARDS).map(card => card.name),
  button: ['Shoot', 'End the phase'],
};
const classOf = new Map(Object.entries(KEYWORDS).flatMap(([cls, words]) => words.map(word => [word, cls] as const)));
/* Longest first, so that a phrase wins over a word inside it. */
const ANY_KEYWORD = new RegExp('\\b(' + [...classOf.keys()].sort((a, b) => b.length - a.length).join('|') + ')\\b', 'g');

/* Plain text to HTML. */
export const markKeywords = (text: string) => esc(text).replace(ANY_KEYWORD, word => '<b class="kw kw-' + classOf.get(word) + '">' + word + '</b>');
