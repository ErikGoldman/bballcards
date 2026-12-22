/* Where each card of a held hand goes. Pure geometry, no DOM. */

/* A card's bottom-centre, measured from the bottom-centre of the hand. y grows downwards, angle is in degrees. */
export interface CardPose { x: number; y: number; angle: number }
export interface FanPlace {
  /* where the pointer finds the card. It stays put when the card is raised, or the edge of the card would move
     out from under the pointer, drop, and come back forever. */
  hit: CardPose;
  /* where the card is drawn */
  shown: CardPose;
}
export interface FanSize {
  /* the width the hand has to fill */
  width: number;
  /* the card at full size, as it is when raised */
  cardWidth: number;
  cardHeight: number;
  /* the size of a card at rest, as a share of the raised one's */
  restScale: number;
}

/* of a resting card's width, when there is room to spare */
const WIDEST_STEP = .8;
const DEGREES_PER_CARD = 4, WIDEST_ANGLE = 9;
/* how far a raised card rises, and how much of its neighbour it still covers */
const RAISE = 14, TUCK = 6;
/* what stays in view of a card pushed towards the edge of the hand */
const NARROWEST_STRIP = 34;

const radians = (degrees: number) => degrees * Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function atRest(count: number, size: FanSize): CardPose[] {
  const cardWidth = size.cardWidth * size.restScale, middle = (count - 1) / 2;
  const tilt = middle ? Math.min(DEGREES_PER_CARD, WIDEST_ANGLE / middle) : 0;
  /* the outer cards lean out by this much at the top */
  const overhang = size.cardHeight * size.restScale * Math.sin(radians(tilt * middle));
  const step = middle ? Math.min(cardWidth * WIDEST_STEP, (size.width - cardWidth - 2 * overhang) / (count - 1)) : 0;
  /* the point below the screen the cards turn about */
  const radius = tilt ? step / Math.sin(radians(tilt)) : 0;
  const drop = (i: number) => radius * (1 - Math.cos(radians(tilt * (i - middle))));
  return Array.from({ length: count }, (_, i) => ({ x: (i - middle) * step, y: drop(i) - drop(0) / 2, angle: tilt * (i - middle) }));
}

/* raised is the index of the raised card, -1 for none */
export function fanOut(count: number, raised: number, size: FanSize): FanPlace[] {
  const rest = atRest(count, size);
  if (raised < 0 || raised >= count) return rest.map(pose => ({ hit: pose, shown: pose }));
  const edge = size.width / 2, half = size.cardWidth / 2, restHalf = half * size.restScale;
  const x = clamp(rest[raised].x, half - edge, edge - half);
  /* A card shows its left side, so the ones to the right have to come out from under the raised card. */
  const clearOfRaised = raised + 1 < count ? Math.max(0, x + half - TUCK - (rest[raised + 1].x - restHalf)) : 0;
  const madeRoom = (pose: CardPose, i: number): CardPose => i < raised
    ? { ...pose, x: pose.x - Math.min(TUCK, edge - restHalf + pose.x) }
    : { ...pose, x: Math.min(pose.x + clearOfRaised, edge + restHalf - NARROWEST_STRIP * (count - i)) };
  return rest.map((pose, i) => {
    if (i === raised) return { hit: pose, shown: { x, y: -RAISE, angle: 0 } };
    const moved = madeRoom(pose, i);
    return { hit: moved, shown: moved };
  });
}
