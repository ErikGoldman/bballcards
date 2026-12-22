/* The picture of the court. Cosmetic only: it reads engine snapshots and events, never the rules. */
import * as THREE from 'three';
import type { GameEvent, Phase, Snap } from '../engine/game.ts';
import { createFlatView } from './flatView.ts';
import type { PlayerLabels } from './playerLabels.ts';
import type { StageArea } from './stageArea.ts';
import { create3dView } from './view3d.ts';

export interface View {
  /* kept above each player's head, side by side; the caller fills them */
  readonly labels: PlayerLabels;
  /* the part of the viewport the defender and his label take up, with room for him to tip either way */
  himBounds(): DOMRect;
  /* show where a card would leave the players, or null to stop; playing events stops it too */
  ghost(pose: Snap | null): void;
  /* move the figures to a pose over some time, outside of any game event */
  glide(s: Snap, ms: number): void;
  /* snap figures to the current state when no animation is running */
  rest(phase: Phase, s: Snap | null): void;
  /* animate events in order, calling step as each one starts and done after the last */
  play(evs: GameEvent[], step: (e: GameEvent) => void, done: () => void): void;
}

export interface ViewParts extends StageArea { reducedMotion: boolean }

export function createView(parts: ViewParts): View {
  const renderer = webglRenderer();
  return renderer ? create3dView(parts, renderer) : createFlatView(parts);
}

function webglRenderer(): THREE.WebGLRenderer | null {
  try { return new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' }) } catch { return null }
}
