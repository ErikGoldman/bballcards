/* Small DOM and HTML helpers shared by the UI parts. */

export function $<E extends HTMLElement = HTMLElement>(selector: string): E {
  const el = document.querySelector<E>(selector);
  if (!el) throw new Error('Missing element ' + selector);
  return el;
}
export const $opt = (selector: string) => document.querySelector<HTMLElement>(selector);
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const signed = (n: number) => (n > 0 ? '+' : '') + n;
export const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's');
