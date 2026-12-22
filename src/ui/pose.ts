/* How the two players stand for a given moment of the game, in metres on the court. Pure numbers, shared by the figures and their ghosts. */
import type { Snap } from '../engine/game.ts';
import type { Zone } from '../engine/rules.ts';

/* p* is the player, d* the defender, x/y/z a position; pt tilts the player. For the defender: da raises his arms, df reaches
   them forward, and stumble is how far he is falling back, negative to his left and positive to his right. */
export const POSE_KEYS = ['px', 'py', 'pz', 'pt', 'dx', 'dy', 'dz', 'da', 'df', 'stumble'] as const;
export type Pose = Record<typeof POSE_KEYS[number], number>;

const ZONE_Z: Record<Zone, number> = { Arc: 8, Mid: 5.7, Paint: 3 };
/* past this much Space he is as far away as he gets, so he never backs out of the picture */
const MOST_OPEN = 12;
const TIGHT_GAP = 1.05, OPEN_GAP = 2.7;
/* how far to the side a stumble carries him */
const STUMBLE_SHIFT = .25;

/* 0 when he is up close, 1 when he is as far off as he gets */
export const openness = (space: number) => Math.min(space, MOST_OPEN) / MOST_OPEN;

export function poseFor(s: Snap): Pose {
  const pz = ZONE_Z[s.zone], stumble = s.offBalance === 'Left' ? -1 : s.offBalance === 'Right' ? 1 : 0;
  return { px: 0, py: 0, pz, pt: 0, dx: stumble * STUMBLE_SHIFT, dy: 0, dz: pz - TIGHT_GAP - (OPEN_GAP - TIGHT_GAP) * openness(s.space), da: s.contest ? 1 : .18, df: 0, stumble };
}
