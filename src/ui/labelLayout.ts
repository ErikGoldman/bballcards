/* Where the two players' labels go: side by side on one line above both heads, each as near its own player as fits. */

export interface LabelSpot {
  /* the player's head, in pixels across the stage */
  headX: number;
  width: number;
}

const GAP = 8, EDGE = 6;

/* Returns the left edge of each label. The player is always left of the defender. right is where the free part of the stage ends. */
export function placeLabels(me: LabelSpot, him: LabelSpot, right: number): { me: number; him: number } {
  let mine = me.headX - me.width / 2, his = him.headX - him.width / 2;
  const both = me.width > 0 && him.width > 0, overlap = both ? mine + me.width + GAP - his : 0;
  if (overlap > 0) { mine -= overlap / 2; his += overlap / 2 }
  mine = Math.max(EDGE, mine);
  if (both) his = Math.max(his, mine + me.width + GAP);
  his = Math.min(his, right - EDGE - him.width);
  if (both) mine = Math.min(mine, his - GAP - me.width);
  return { me: mine, him: his };
}
