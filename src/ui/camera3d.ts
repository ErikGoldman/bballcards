/* The camera: off to the side of the player's shoulder, so the player never stands in front of the defender,
   and following the player from zone to zone. */
import * as THREE from 'three';
import type { Pose } from './pose.ts';

/* How far round from straight behind the player. The hoop is up and to the right. */
export const CAMERA_AZIMUTH = 46 * Math.PI / 180;
const ELEVATION = 15 * Math.PI / 180, LENS = 30;
const TO_CAMERA = new THREE.Vector3(Math.sin(CAMERA_AZIMUTH) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(CAMERA_AZIMUTH) * Math.cos(ELEVATION));
/* A metre at the players takes this share of the stage's height, or of its free width where that is less. */
const METRE_OF_HEIGHT = .235, METRE_OF_WIDTH = .125;
/* Where the players' feet go in the free part of the stage: low, to leave room for labels over their heads. */
const FEET_Y = .85;
/* Across, they start left and end up right as they work towards the hoop, so there is room for the zones they can still move to. */
const FEET_X = { base: .64, perMetreOut: -.035 };
/* Between the two of them, a little closer to the player */
const FOCUS_AHEAD = .7;

export interface CourtCamera {
  readonly lens: THREE.PerspectiveCamera;
  follow(p: Pose): void;
  /* freeWidth is how much of the stage, from the left, nothing covers */
  resize(width: number, height: number, freeWidth: number): void;
  /* a point on the court, in pixels from the stage's top left */
  onStage(x: number, y: number, z: number): { x: number; y: number };
}

export function createCourtCamera(): CourtCamera {
  const lens = new THREE.PerspectiveCamera(LENS, 1, .1, 90), focus = new THREE.Vector3(), projected = new THREE.Vector3();
  let width = 1, height = 1, free = 1, distance = 10;
  return {
    lens,
    follow(p) {
      focus.set(0, 0, p.pz - FOCUS_AHEAD);
      lens.position.copy(TO_CAMERA).multiplyScalar(distance).add(focus);
      lens.lookAt(focus); lens.updateMatrixWorld();
      const feetX = FEET_X.base + FEET_X.perMetreOut * p.pz;
      lens.setViewOffset(free, height, (.5 - feetX) * free, (.5 - FEET_Y) * height, width, height);
    },
    resize(w, h, freeWidth) {
      width = w; height = h; free = freeWidth;
      distance = h / (2 * Math.tan(THREE.MathUtils.degToRad(LENS / 2)) * Math.min(h * METRE_OF_HEIGHT, freeWidth * METRE_OF_WIDTH));
      lens.aspect = freeWidth / h;
    },
    onStage(x, y, z) {
      projected.set(x, y, z).project(lens);
      return { x: (projected.x + 1) / 2 * width, y: (1 - projected.y) / 2 * height };
    },
  };
}
