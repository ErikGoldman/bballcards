/* The copy of a card that follows the pointer while it is dragged or carried. */
export interface CarriedCard {
  follow(x: number, y: number): void;
  /* Whether letting go here would play it. It is then over the court, and shrinks to leave what it previews in view. */
  setArmed(armed: boolean): void;
  remove(): void;
}

const SCREEN_EDGE = 8;

/* x and y are where the pointer took hold of it */
export function carryCard(card: HTMLElement, x: number, y: number): CarriedCard {
  /* A card in the fan is turned and scaled, so its box on screen gives only its centre. */
  const box = card.getBoundingClientRect(), { offsetWidth: width, offsetHeight: height } = card;
  const gripX = x - (box.left + box.right - width) / 2, gripY = y - (box.top + box.bottom - height) / 2;
  const copy = card.cloneNode(true) as HTMLElement;
  copy.inert = true;
  /* The holder follows the pointer at once, while the card in it takes its time to shrink and grow. */
  const holder = document.createElement('div');
  holder.className = 'carried';
  Object.assign(holder.style, { width: width + 'px', height: height + 'px' });
  /* from the grip to the middle of the card's lower edge, which is what the pointer holds over the court */
  holder.style.setProperty('--to-grip', (gripX - width / 2) + 'px ' + (gripY - height) + 'px');
  holder.append(copy); document.body.append(holder);
  /* Taken low on the screen, the whole card still has to be readable. */
  const lowest = () => innerHeight - height - SCREEN_EDGE;
  const follow = (toX: number, toY: number) => { holder.style.transform = 'translate(' + (toX - gripX) + 'px,' + Math.min(toY - gripY, lowest()) + 'px)' };
  follow(x, y);
  return { follow, setArmed: armed => holder.classList.toggle('armed', armed), remove: () => holder.remove() };
}
