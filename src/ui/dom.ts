/* Small DOM and HTML helpers shared by the UI parts. */

export function $<E extends HTMLElement = HTMLElement>(selector: string): E {
  const el = document.querySelector<E>(selector);
  if (!el) throw new Error('Missing element ' + selector);
  return el;
}
/* Says something to screen readers. Cleared first, so the same words twice are read twice. */
export function announce(text: string): void {
  const el = $('#announce');
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = text });
}
export const $opt = (selector: string) => document.querySelector<HTMLElement>(selector);
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
