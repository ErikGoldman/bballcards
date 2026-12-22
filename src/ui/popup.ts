/* The one popup: a note attached to a card, or a tip attached to the stat that was tapped. */
import { placePopup, type Box } from './popupPlace.ts';

export interface Popup {
  /* html is trusted. The popup stays off keepOff where it can. */
  show(html: string, anchor: Box, keepOff?: Box[]): void;
  hide(): void;
  /* Makes it stand out until it shows something else. */
  stress(): void;
}

export function createPopup(reducedMotion: boolean): Popup {
  const el = document.createElement('div'), body = document.createElement('div');
  el.id = 'popup'; body.className = 'pn'; el.hidden = true;
  /* Screen readers get the same from the card's label and from announce(). */
  el.setAttribute('aria-hidden', 'true');
  el.append(body); document.body.append(el);
  let shown = '';
  return {
    show(html, anchor, keepOff = []) {
      if (el.hidden || html !== shown) { body.innerHTML = shown = html; el.classList.remove('stressed') }
      el.hidden = false;
      const place = placePopup(anchor, { width: el.offsetWidth, height: el.offsetHeight }, { width: innerWidth, height: innerHeight }, keepOff);
      el.dataset.side = place.side;
      el.style.left = place.left + 'px'; el.style.top = place.top + 'px';
      el.style.setProperty('--pointer', place.pointer + 'px');
    },
    hide() { el.hidden = true },
    stress() {
      el.classList.add('stressed');
      if (!reducedMotion) body.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
    },
  };
}
