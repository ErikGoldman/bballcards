/* Which cards on screen are still in the hand. Two of the same card look alike, so ids cannot tell them apart. */
import type { CardId } from '../engine/rules.ts';

export interface HeldCards {
  /* changes whenever the whole hand is replaced */
  deal: string;
  /* cards played from this deal so far. The hand's size cannot say: a card that draws one leaves it the same. */
  plays: number;
  ids: readonly CardId[];
}

/* For each card now held, its place in the hand before, or null if it was just drawn.
   Playing a card takes out one place and draws go on the end, so knowing which place was sent off settles it. */
export function placesBefore(before: HeldCards, now: HeldCards, sentOff: number | null): (number | null)[] {
  if (before.deal !== now.deal) return now.ids.map(() => null);
  const played = now.plays > before.plays ? sentOff : null;
  const left = before.ids.map((_, place) => place).filter(place => place !== played);
  return now.ids.map((id, i) => i < left.length && before.ids[left[i]] === id ? left[i] : null);
}
