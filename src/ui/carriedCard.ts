/* The copy of a card that follows the pointer while it is dragged or carried. */
export interface CarriedCard {
  follow(x: number, y: number): void;
  /* whether letting go here would play it */
  setArmed(armed: boolean): void;
  remove(): void;
}

/* x and y are where the pointer took hold of it */
export function carryCard(card: HTMLElement, x: number, y: number): CarriedCard {
  /* A card in the fan is turned and scaled, so its box on screen gives only its centre. */
  const box = card.getBoundingClientRect(), { offsetWidth: width, offsetHeight: height } = card;
  const gripX = x - (box.left + box.right - width) / 2, gripY = y - (box.top + box.bottom - height) / 2;
  const copy = card.cloneNode(true) as HTMLElement;
  copy.classList.add('carried');
  copy.inert = true;
  Object.assign(copy.style, { width: width + 'px', height: height + 'px' });
  document.body.append(copy);
  const follow = (toX: number, toY: number) => { copy.style.transform = 'translate(' + (toX - gripX) + 'px,' + (toY - gripY) + 'px)' };
  follow(x, y);
  return { follow, setArmed: armed => copy.classList.toggle('armed', armed), remove: () => copy.remove() };
}
